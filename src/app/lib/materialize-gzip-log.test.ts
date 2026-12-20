import { gzipSync } from 'node:zlib'
import { mkdtemp, readdir, readFile, rm, statfs, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fileLooksLikeGzip,
  materializeGzipLog,
  unsupportedCompressionKind,
} from './materialize-gzip-log'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    statfs: vi.fn(actual.statfs),
  }
})

const dirs: string[] = []
const temps: string[] = []

afterEach(async () => {
  vi.mocked(statfs).mockClear()
  await Promise.all(temps.splice(0).map((path) => rm(path, { force: true })))
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'mongoscope-gzip-'))
  dirs.push(dir)
  return dir
}

async function gunzipTemps(): Promise<string[]> {
  const names = await readdir(tmpdir())
  return names.filter((name) => name.startsWith('mongoscope-gunzip-'))
}

describe('fileLooksLikeGzip', () => {
  it('detects gzip magic and rejects plain logs', async () => {
    const dir = await makeTempDir()
    const plain = join(dir, 'mongod.log')
    const gz = join(dir, 'mongod.log.1.gz')
    await writeFile(plain, '{"msg":"ok"}\n', 'utf8')
    await writeFile(gz, gzipSync(Buffer.from('{"msg":"ok"}\n')))

    await expect(fileLooksLikeGzip(plain)).resolves.toBe(false)
    await expect(fileLooksLikeGzip(gz)).resolves.toBe(true)
  })

  it('returns false for an empty file', async () => {
    const dir = await makeTempDir()
    const empty = join(dir, 'empty.log')
    await writeFile(empty, '')
    await expect(fileLooksLikeGzip(empty)).resolves.toBe(false)
  })
})

describe('unsupportedCompressionKind', () => {
  it('detects bzip2, zstd, and xz magic', async () => {
    const dir = await makeTempDir()
    const bz2 = join(dir, 'mongod.log.1.bz2')
    const zst = join(dir, 'mongod.log.1.zst')
    const xz = join(dir, 'mongod.log.1.xz')
    await writeFile(bz2, Buffer.from([0x42, 0x5a, 0x68, 0x39, 0x00]))
    await writeFile(zst, Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x00]))
    await writeFile(xz, Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]))

    await expect(unsupportedCompressionKind(bz2)).resolves.toBe('bzip2')
    await expect(unsupportedCompressionKind(zst)).resolves.toBe('zstd')
    await expect(unsupportedCompressionKind(xz)).resolves.toBe('xz')
  })
})

describe('materializeGzipLog', () => {
  it('writes the decompressed bytes to a temp log', async () => {
    const dir = await makeTempDir()
    const gz = join(dir, 'mongod.log.1.gz')
    const body = '{"t":{"$date":"2024-01-01T00:00:00.000Z"},"msg":"rotated"}\n'
    await writeFile(gz, gzipSync(Buffer.from(body)))

    const tempPath = await materializeGzipLog(gz, 1024)
    temps.push(tempPath)
    await expect(readFile(tempPath, 'utf8')).resolves.toBe(body)
  })

  it('stops at the byte cap and deletes the partial temp file', async () => {
    const dir = await makeTempDir()
    const gz = join(dir, 'big.log.gz')
    await writeFile(gz, gzipSync(Buffer.alloc(64, 0x61)))
    const before = await gunzipTemps()

    await expect(materializeGzipLog(gz, 16)).rejects.toThrow(
      /too large after decompression \(read \d+ bytes; limit is 16 bytes\)/,
    )

    const after = await gunzipTemps()
    expect(after.filter((name) => !before.includes(name))).toEqual([])
  })

  it('rejects a truncated gzip and deletes the partial temp file', async () => {
    const dir = await makeTempDir()
    const gz = join(dir, 'trunc.log.gz')
    const full = gzipSync(Buffer.from('{"msg":"ok"}\n'.repeat(20)))
    await writeFile(gz, full.subarray(0, Math.max(10, full.length - 8)))
    const before = await gunzipTemps()

    await expect(materializeGzipLog(gz, 1024)).rejects.toThrow(/truncated or corrupt/)

    const after = await gunzipTemps()
    expect(after.filter((name) => !before.includes(name))).toEqual([])
  })

  it('rejects gzip materialize when the temp dir has no free space', async () => {
    const dir = await makeTempDir()
    const gz = join(dir, 'mongod.log.1.gz')
    await writeFile(gz, gzipSync(Buffer.from('{"msg":"ok"}\n')))
    vi.mocked(statfs).mockResolvedValueOnce({
      type: 0,
      bsize: 4096,
      blocks: 1,
      bfree: 0,
      bavail: 0,
      files: 1,
      ffree: 0,
      frsize: 4096,
    })

    await expect(materializeGzipLog(gz, 1024)).rejects.toThrow(
      'Not enough disk space to decompress this gzip log.',
    )
  })
})
