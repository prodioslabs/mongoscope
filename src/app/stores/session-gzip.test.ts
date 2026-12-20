import { gzipSync } from 'node:zlib'
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MAX_READ_BYTES } from '../../parser'
import { disposeMaterializedLogTempSync, useSession } from './session'

const dirs: string[] = []

afterEach(async () => {
  useSession.getState().resetToWelcome()
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

beforeEach(() => {
  useSession.getState().resetToWelcome()
})

function jsonLine(msg: string): string {
  return `{"t":{"$date":"2024-01-01T00:00:00.000Z"},"s":"I","c":"COMMAND","id":51803,"ctx":"conn1","msg":"${msg}","attr":{"type":"command","ns":"db.col","durationMillis":200,"planSummary":"IXSCAN { a: 1 }","docsExamined":1,"nreturned":1,"command":{"find":"col","filter":{}}}}`
}

async function makeDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'session-gzip-'))
  dirs.push(dir)
  return dir
}

async function expectTempGone(path: string): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await access(path)
    } catch (error) {
      expect(error).toMatchObject({ code: 'ENOENT' })
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`temp file still exists: ${path}`)
}

describe('session gzip logs', () => {
  it('parses a gzip-compressed mongod log instead of opening an empty dashboard', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    await writeFile(path, gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`)))

    const result = await useSession.getState().startParse(path)
    expect(result).toBe('ok')
    expect(useSession.getState().logPath).toBe(path)
    expect(useSession.getState().elevatedTempPath).not.toBeNull()
    expect(useSession.getState().logStore?.rowCount).toBe(1)
    expect(useSession.getState().logStore?.getEntry(0).msg).toBe('from-gzip')
    expect(useSession.getState().queryPatterns?.patterns.length).toBeGreaterThan(0)
  })

  it('deletes the previous gzip temp when the next log is chosen', async () => {
    const dir = await makeDir()
    const gz = join(dir, 'mongod.log.1.gz')
    const plain = join(dir, 'mongod.log')
    await writeFile(gz, gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`)))
    await writeFile(plain, `${jsonLine('plain')}\n`, 'utf8')

    await useSession.getState().startParse(gz)
    const firstTemp = useSession.getState().elevatedTempPath
    expect(firstTemp).not.toBeNull()

    await useSession.getState().startParse(plain)
    expect(useSession.getState().elevatedTempPath).toBeNull()
    if (firstTemp != null) {
      await expect(access(firstTemp)).rejects.toMatchObject({ code: 'ENOENT' })
    }
  })

  it('deletes the gzip temp on resetToWelcome', async () => {
    const dir = await makeDir()
    const gz = join(dir, 'mongod.log.1.gz')
    await writeFile(gz, gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`)))
    await useSession.getState().startParse(gz)
    const tempPath = useSession.getState().elevatedTempPath
    expect(tempPath).not.toBeNull()

    useSession.getState().resetToWelcome()
    if (tempPath != null) {
      await expectTempGone(tempPath)
    }
  })

  it('shows a plain error for a truncated gzip', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    const full = gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`.repeat(20)))
    await writeFile(path, full.subarray(0, Math.max(10, full.length - 8)))

    await expect(useSession.getState().startParse(path)).resolves.toBe('error')
    expect(useSession.getState().screen).toBe('welcome')
    expect(useSession.getState().parseError).toMatch(/truncated or corrupt/)
    expect(useSession.getState().logStore).toBeNull()
  })

  it('shows a plain error for a .gz name that is not gzip', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    await writeFile(path, `${jsonLine('plain')}\n`, 'utf8')

    await expect(useSession.getState().startParse(path)).resolves.toBe('error')
    expect(useSession.getState().parseError).toBe(
      'This file is named .gz but is not gzip-compressed.',
    )
    expect(useSession.getState().screen).toBe('welcome')
  })

  it('shows a plain error for a zero-byte .gz', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    await writeFile(path, '')

    await expect(useSession.getState().startParse(path)).resolves.toBe('error')
    expect(useSession.getState().parseError).toBe('This gzip log is empty.')
    expect(useSession.getState().screen).toBe('welcome')
  })

  it('reparses a gzip log from the decompressed temp when the tail size changes', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    await writeFile(path, gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`)))

    await expect(useSession.getState().startParse(path)).resolves.toBe('ok')
    const tempPath = useSession.getState().elevatedTempPath
    expect(tempPath).not.toBeNull()

    await useSession.getState().setLogTailLines(10_000)
    expect(useSession.getState().parseError).toBeNull()
    expect(useSession.getState().screen).toBe('dashboard')
    expect(useSession.getState().logStore?.getEntry(0).msg).toBe('from-gzip')
    expect(useSession.getState().elevatedTempPath).toBe(tempPath)
  })

  it('opens the dashboard for a gzip with no log lines', async () => {
    const dir = await makeDir()
    const path = join(dir, 'empty-lines.log.gz')
    await writeFile(path, gzipSync(Buffer.from('')))

    await expect(useSession.getState().startParse(path)).resolves.toBe('ok')
    expect(useSession.getState().screen).toBe('dashboard')
    expect(useSession.getState().logStore?.rowCount).toBe(0)
    expect(useSession.getState().queryPatterns?.patterns).toEqual([])
  })

  it('rejects a gzip that decompresses past the session byte cap', async () => {
    const dir = await makeDir()
    const path = join(dir, 'mongod.log.1.gz')
    await writeFile(path, gzipSync(Buffer.alloc(MAX_READ_BYTES + 1, 0x61)))

    await expect(useSession.getState().startParse(path)).resolves.toBe('error')
    expect(useSession.getState().parseError).toMatch(
      /too large after decompression \(read \d+ bytes; limit is 134217728 bytes\)/,
    )
    expect(useSession.getState().screen).toBe('welcome')
    expect(useSession.getState().elevatedTempPath).toBeNull()
  }, 120_000)

  it('unlinks the gzip temp on process-exit cleanup', async () => {
    const dir = await makeDir()
    const gz = join(dir, 'mongod.log.1.gz')
    await writeFile(gz, gzipSync(Buffer.from(`${jsonLine('from-gzip')}\n`)))
    await useSession.getState().startParse(gz)
    const tempPath = useSession.getState().elevatedTempPath
    expect(tempPath).not.toBeNull()

    disposeMaterializedLogTempSync()
    expect(useSession.getState().elevatedTempPath).toBeNull()
    if (tempPath != null) {
      await expect(access(tempPath)).rejects.toMatchObject({ code: 'ENOENT' })
    }
  })

  it('shows unsupported compression for bzip2, zstd, and xz', async () => {
    const dir = await makeDir()
    const cases = [
      { name: 'mongod.log.1.bz2', bytes: Buffer.from([0x42, 0x5a, 0x68, 0x39]), kind: 'bzip2' },
      { name: 'mongod.log.1.zst', bytes: Buffer.from([0x28, 0xb5, 0x2f, 0xfd]), kind: 'zstd' },
      {
        name: 'mongod.log.1.xz',
        bytes: Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]),
        kind: 'xz',
      },
    ] as const

    for (const entry of cases) {
      const path = join(dir, entry.name)
      await writeFile(path, entry.bytes)
      await expect(useSession.getState().startParse(path)).resolves.toBe('error')
      expect(useSession.getState().parseError).toBe(
        `Unsupported compression (${entry.kind}). Decompress the file first, then open the plain log.`,
      )
      expect(useSession.getState().screen).toBe('welcome')
    }
  })
})
