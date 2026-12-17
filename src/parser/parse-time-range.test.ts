import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { probeLogFileCoverage } from '../log-time-range/probe-coverage'
import { parseLogFileTimeRange } from './parse-time-range'

const dirs: string[] = []

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function jsonLine(iso: string, msg: string, extra = ''): string {
  return `{"t":{"$date":"${iso}"},"s":"I","c":"COMMAND","id":1,"ctx":"conn1","msg":"${msg}"${extra}}`
}

async function writeFixture(lines: string[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'parse-time-range-'))
  dirs.push(dir)
  const path = join(dir, 'mongod.log')
  await writeFile(path, `${lines.join('\n')}\n`, 'utf8')
  return path
}

describe('probeLogFileCoverage', () => {
  it('reads first and last timestamps cheaply', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'first'),
      jsonLine('2024-01-01T00:00:30.000Z', 'mid'),
      jsonLine('2024-01-01T01:00:00.000Z', 'last'),
    ])
    const coverage = await probeLogFileCoverage(path)
    expect(coverage?.firstTimestampMs).toBe(Date.parse('2024-01-01T00:00:00.000Z'))
    expect(coverage?.lastTimestampMs).toBe(Date.parse('2024-01-01T01:00:00.000Z'))
  })
})

describe('parseLogFileTimeRange', () => {
  it('filters lines to the inclusive range', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'a'),
      jsonLine('2024-01-01T00:10:00.000Z', 'b'),
      jsonLine('2024-01-01T00:20:00.000Z', 'c'),
      jsonLine('2024-01-01T00:30:00.000Z', 'd'),
    ])
    const result = await parseLogFileTimeRange(path, {
      range: {
        fromMs: Date.parse('2024-01-01T00:10:00.000Z'),
        toMs: Date.parse('2024-01-01T00:20:00.000Z'),
      },
    })
    expect(result.matchedLineCount).toBe(2)
    expect(result.store.rowCount).toBe(2)
    expect(result.store.getEntry(0).msg).toBe('b')
    expect(result.store.getEntry(1).msg).toBe('c')
  })

  it('counts untimed lines and excludes them', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'timed'),
      '2024-01-01T00:00:00.000+0000 I CONTROL [init] legacy',
      jsonLine('2024-01-01T00:01:00.000Z', 'timed2'),
    ])
    const result = await parseLogFileTimeRange(path, {
      range: { fromMs: null, toMs: null },
    })
    expect(result.untimedLineCount).toBe(1)
    expect(result.matchedLineCount).toBe(2)
  })

  it('keeps out-of-order timestamps that still fall in range', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:20:00.000Z', 'late-first'),
      jsonLine('2024-01-01T00:10:00.000Z', 'early-second'),
      jsonLine('2024-01-01T00:30:00.000Z', 'latest'),
    ])
    const result = await parseLogFileTimeRange(path, {
      range: {
        fromMs: Date.parse('2024-01-01T00:10:00.000Z'),
        toMs: Date.parse('2024-01-01T00:20:00.000Z'),
      },
    })
    expect(result.matchedLineCount).toBe(2)
    const msgs = [result.store.getEntry(0).msg, result.store.getEntry(1).msg]
    expect(msgs).toContain('late-first')
    expect(msgs).toContain('early-second')
  })

  it('handles a truncated last line without crashing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'parse-time-range-trunc-'))
    dirs.push(dir)
    const path = join(dir, 'mongod.log')
    await writeFile(
      path,
      `${jsonLine('2024-01-01T00:00:00.000Z', 'ok')}\n{"t":{"$date":"2024-01-01T00:01:00.000Z"`,
      'utf8',
    )
    const result = await parseLogFileTimeRange(path, {
      range: { fromMs: null, toMs: null },
    })
    expect(result.matchedLineCount).toBeGreaterThanOrEqual(1)
    expect(result.store.getEntry(0).msg).toBe('ok')
  })

  it('sets truncatedByByteCap when the window exceeds maxBytes', async () => {
    const lines = Array.from({ length: 40 }, (_, i) => {
      const sec = String(i).padStart(2, '0')
      // Pad msg so each line is > 200 bytes → 40 lines easily exceed a tiny cap.
      const pad = 'x'.repeat(200)
      return jsonLine(`2024-01-01T00:00:${sec}.000Z`, `line-${sec}-${pad}`)
    })
    const path = await writeFixture(lines)
    const result = await parseLogFileTimeRange(path, {
      range: { fromMs: null, toMs: null },
      maxBytes: 1500,
    })
    expect(result.truncatedByByteCap).toBe(true)
    expect(result.store.rowCount).toBeGreaterThan(0)
    expect(result.store.rowCount).toBeLessThan(40)
  })

  it('returns empty match when range overlaps coverage but no lines match', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'a'),
      jsonLine('2024-01-01T01:00:00.000Z', 'b'),
    ])
    const result = await parseLogFileTimeRange(path, {
      range: {
        fromMs: Date.parse('2024-01-01T00:30:00.000Z'),
        toMs: Date.parse('2024-01-01T00:40:00.000Z'),
      },
    })
    expect(result.matchedLineCount).toBe(0)
    expect(result.store.rowCount).toBe(0)
  })

  it('can read a range that predates a typical tail window', async () => {
    const lines = Array.from({ length: 30 }, (_, i) => {
      const hour = String(i).padStart(2, '0')
      return jsonLine(`2024-01-01T${hour}:00:00.000Z`, `h-${hour}`)
    })
    const path = await writeFixture(lines)
    const result = await parseLogFileTimeRange(path, {
      range: {
        fromMs: Date.parse('2024-01-01T00:00:00.000Z'),
        toMs: Date.parse('2024-01-01T02:00:00.000Z'),
      },
    })
    expect(result.matchedLineCount).toBe(3)
    expect(result.store.getEntry(0).msg).toBe('h-00')
  })
})
