import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppliedLogTimeRange } from '../../log-time-range'
import { resolveLogReadPath, useSession } from './session'

const dirs: string[] = []

afterEach(async () => {
  useSession.getState().resetToWelcome()
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

beforeEach(() => {
  useSession.getState().resetToWelcome()
})

function jsonLine(iso: string, msg: string): string {
  return `{"t":{"$date":"${iso}"},"s":"I","c":"COMMAND","id":51803,"ctx":"conn1","msg":"${msg}","attr":{"type":"command","ns":"db.col","durationMillis":200,"planSummary":"IXSCAN { a: 1 }","docsExamined":1,"nreturned":1,"command":{"find":"col","filter":{}}}}`
}

async function writeFixture(lines: string[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'session-time-range-'))
  dirs.push(dir)
  const path = join(dir, 'mongod.log')
  await writeFile(path, `${lines.join('\n')}\n`, 'utf8')
  return path
}

function applied(
  partial: Partial<AppliedLogTimeRange> & Pick<AppliedLogTimeRange, 'fromMs' | 'toMs'>,
): AppliedLogTimeRange {
  return {
    fromExpression: partial.fromExpression ?? 'end-1h',
    toExpression: partial.toExpression ?? 'end',
    fromMs: partial.fromMs,
    toMs: partial.toMs,
    zone: partial.zone ?? 'utc',
    anchor: partial.anchor ?? 'log-end',
  }
}

describe('resolveLogReadPath', () => {
  it('prefers the elevated temp copy over the original path', () => {
    expect(resolveLogReadPath('/var/log/mongodb/mongod.log', '/tmp/elevated.log')).toBe(
      '/tmp/elevated.log',
    )
    expect(resolveLogReadPath('/var/log/mongodb/mongod.log', null)).toBe(
      '/var/log/mongodb/mongod.log',
    )
    expect(resolveLogReadPath(null, null)).toBeNull()
  })
})

describe('session logTimeRange', () => {
  it('clears time range when a new log is loaded', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'a'),
      jsonLine('2024-01-01T01:00:00.000Z', 'b'),
    ])
    const ok = await useSession.getState().startParse(path)
    expect(ok).toBe('ok')

    await useSession.getState().setLogTimeRange(
      applied({
        fromMs: Date.parse('2024-01-01T00:30:00.000Z'),
        toMs: Date.parse('2024-01-01T02:00:00.000Z'),
      }),
    )
    expect(useSession.getState().logTimeRange).not.toBeNull()

    const path2 = await writeFixture([jsonLine('2024-02-01T00:00:00.000Z', 'c')])
    const ok2 = await useSession.getState().startParse(path2)
    expect(ok2).toBe('ok')
    expect(useSession.getState().logTimeRange).toBeNull()
    expect(useSession.getState().logTimeRangeMeta).toBeNull()
  })

  it('applying tail size clears an active time range', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'a'),
      jsonLine('2024-01-01T01:00:00.000Z', 'b'),
    ])
    await useSession.getState().startParse(path)
    await useSession.getState().setLogTimeRange(
      applied({
        fromMs: Date.parse('2024-01-01T00:00:00.000Z'),
        toMs: Date.parse('2024-01-01T02:00:00.000Z'),
      }),
    )
    expect(useSession.getState().logTimeRange).not.toBeNull()

    await useSession.getState().setLogTailLines(10_000)
    expect(useSession.getState().logTimeRange).toBeNull()
  })

  it('keeps expressions on the applied range for re-resolve', async () => {
    const path = await writeFixture([
      jsonLine('2024-01-01T00:00:00.000Z', 'a'),
      jsonLine('2024-01-01T01:00:00.000Z', 'b'),
    ])
    await useSession.getState().startParse(path)
    await useSession.getState().setLogTimeRange(
      applied({
        fromExpression: 'end-1h',
        toExpression: 'end',
        fromMs: Date.parse('2024-01-01T00:00:00.000Z'),
        toMs: Date.parse('2024-01-01T01:00:00.000Z'),
        zone: 'local',
        anchor: 'log-end',
      }),
    )
    const range = useSession.getState().logTimeRange
    expect(range?.fromExpression).toBe('end-1h')
    expect(range?.toExpression).toBe('end')
    expect(range?.zone).toBe('local')
  })
})
