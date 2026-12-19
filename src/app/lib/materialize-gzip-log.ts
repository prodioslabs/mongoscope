import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, statfs, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { finished } from 'node:stream/promises'
import { createGunzip } from 'node:zlib'
import { isNodeErrnoException } from '../../lib/node-errno'

const GZIP_MAGIC_0 = 0x1f
const GZIP_MAGIC_1 = 0x8b

export type UnsupportedCompressionKind = 'bzip2' | 'zstd' | 'xz'

/** True when the file starts with the gzip magic bytes. */
export async function fileLooksLikeGzip(path: string): Promise<boolean> {
  const header = await readFilePrefix(path, 2)
  return header.length === 2 && header[0] === GZIP_MAGIC_0 && header[1] === GZIP_MAGIC_1
}

/** Detect bzip2 / zstd / xz magic. Gzip is handled separately. */
export async function unsupportedCompressionKind(
  path: string,
): Promise<UnsupportedCompressionKind | null> {
  const header = await readFilePrefix(path, 6)
  if (header.length >= 3 && header[0] === 0x42 && header[1] === 0x5a && header[2] === 0x68) {
    return 'bzip2'
  }
  if (
    header.length >= 4 &&
    header[0] === 0x28 &&
    header[1] === 0xb5 &&
    header[2] === 0x2f &&
    header[3] === 0xfd
  ) {
    return 'zstd'
  }
  if (
    header.length >= 6 &&
    header[0] === 0xfd &&
    header[1] === 0x37 &&
    header[2] === 0x7a &&
    header[3] === 0x58 &&
    header[4] === 0x5a &&
    header[5] === 0x00
  ) {
    return 'xz'
  }
  return null
}

/**
 * Decompress a gzip log into a user-owned `0600` temp file.
 * Stops and deletes the temp file when decompressed bytes would exceed `maxBytes`.
 * Caller must unlink when done (session teardown).
 */
export async function materializeGzipLog(path: string, maxBytes: number): Promise<string> {
  await assertTempDirHasFreeSpace()

  const tempPath = join(tmpdir(), `mongoscope-gunzip-${randomBytes(8).toString('hex')}.log`)
  const input = createReadStream(path)
  const gunzip = createGunzip()
  const output = createWriteStream(tempPath, { mode: 0o600 })
  let written = 0

  ignoreStreamErrors(input)
  ignoreStreamErrors(gunzip)
  ignoreStreamErrors(output)

  try {
    input.pipe(gunzip)
    for await (const chunk of gunzip) {
      const bytes = Buffer.from(chunk)
      const next = written + bytes.length
      if (next > maxBytes) {
        throw new Error(
          `This gzip log is too large after decompression (read ${next} bytes; limit is ${maxBytes} bytes).`,
        )
      }
      written = next
      if (!output.write(bytes)) {
        await once(output, 'drain')
      }
    }
    output.end()
    await once(output, 'finish')
    return tempPath
  } catch (error) {
    input.unpipe(gunzip)
    input.destroy()
    gunzip.destroy()
    output.destroy()
    await Promise.allSettled([finished(input), finished(gunzip), finished(output)])
    await unlink(tempPath).catch(() => undefined)
    throw wrapGzipMaterializeError(error, written, maxBytes)
  }
}

function ignoreStreamErrors(stream: NodeJS.EventEmitter): void {
  stream.on('error', function ignoreGzipStreamError() {
    // Destroy races can emit after catch; finished() waits for close.
  })
}

async function readFilePrefix(path: string, length: number): Promise<Buffer> {
  const fh = await open(path, 'r')
  try {
    const buf = Buffer.alloc(length)
    const { bytesRead } = await fh.read(buf, 0, length, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    await fh.close()
  }
}

async function assertTempDirHasFreeSpace(): Promise<void> {
  try {
    const stats = await statfs(tmpdir())
    if (stats.bavail === 0) {
      throw new Error('Not enough disk space to decompress this gzip log.')
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'Not enough disk space to decompress this gzip log.'
    ) {
      throw error
    }
    // statfs may be unavailable; ENOSPC during write still maps to the same message.
  }
}

function wrapGzipMaterializeError(error: unknown, written: number, maxBytes: number): Error {
  if (error instanceof Error && error.message.startsWith('This gzip log is too large')) {
    return error
  }
  if (
    error instanceof Error &&
    error.message === 'Not enough disk space to decompress this gzip log.'
  ) {
    return error
  }
  if (isNodeErrnoException(error) && error.code === 'ENOSPC') {
    return new Error('Not enough disk space to decompress this gzip log.')
  }
  return new Error(
    `Could not decompress this gzip log (truncated or corrupt). Read ${written} bytes before stopping (limit ${maxBytes} bytes).`,
  )
}
