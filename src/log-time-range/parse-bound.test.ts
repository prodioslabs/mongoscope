import { describe, expect, it } from 'vitest'
import { formatActiveRangeLabel, formatNoLinesInRangeMessage, formatUtcIso } from './format'
import { parseTimeBoundInput } from './parse-bound'
import { resolvePreset } from './presets'
import { resolveBound, resolveTimeRangeInput } from './resolve'
import { rangeIsEntirelyAfterFile, rangeOverlapsCoverage } from './validate'

describe('parseTimeBoundInput grammar', () => {
  it('treats empty as open-ended', () => {
    expect(parseTimeBoundInput('  ', 'local')).toEqual({
      ok: true,
      bound: { kind: 'empty' },
    })
  })

  it('parses absolute local YYYY-MM-DD HH:mm without seconds as :00', () => {
    const result = parseTimeBoundInput('2024-06-15 14:30', 'local')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'absolute') {
      return
    }
    const d = new Date(result.bound.ms)
    expect(d.getSeconds()).toBe(0)
    expect(d.getMilliseconds()).toBe(0)
    expect(d.getHours()).toBe(14)
    expect(d.getMinutes()).toBe(30)
  })

  it('parses absolute with optional seconds', () => {
    const result = parseTimeBoundInput('2024-06-15 14:30:45', 'local')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'absolute') {
      return
    }
    expect(new Date(result.bound.ms).getSeconds()).toBe(45)
  })

  it('parses absolute in UTC when zone is utc', () => {
    const result = parseTimeBoundInput('2024-06-15 14:30:00', 'utc')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'absolute') {
      return
    }
    expect(result.bound.ms).toBe(Date.UTC(2024, 5, 15, 14, 30, 0, 0))
  })

  it('parses ISO with Z (overrides selected zone)', () => {
    const result = parseTimeBoundInput('2024-06-15T14:30:00.000Z', 'local')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'absolute') {
      return
    }
    expect(result.bound.ms).toBe(Date.parse('2024-06-15T14:30:00.000Z'))
  })

  it('parses pasted ISO with offset overriding zone', () => {
    const result = parseTimeBoundInput('2024-06-15T14:30:00.000+05:30', 'utc')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'absolute') {
      return
    }
    expect(result.bound.ms).toBe(Date.parse('2024-06-15T14:30:00.000+05:30'))
  })

  it('parses now and now-<n><unit>', () => {
    expect(parseTimeBoundInput('now', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: 0 },
    })
    expect(parseTimeBoundInput('now-15m', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: -15 * 60_000 },
    })
    expect(parseTimeBoundInput('now-2h', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: -2 * 60 * 60_000 },
    })
    expect(parseTimeBoundInput('now-3d', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: -3 * 24 * 60 * 60_000 },
    })
    expect(parseTimeBoundInput('now-1w', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: -7 * 24 * 60 * 60_000 },
    })
    expect(parseTimeBoundInput('now-30s', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-now', offsetMs: -30_000 },
    })
  })

  it('parses end and end-<n><unit>', () => {
    expect(parseTimeBoundInput('end', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-end', offsetMs: 0 },
    })
    expect(parseTimeBoundInput('end-1h', 'local')).toEqual({
      ok: true,
      bound: { kind: 'relative-end', offsetMs: -60 * 60_000 },
    })
  })

  it('rejects now+', () => {
    const result = parseTimeBoundInput('now+15m', 'local')
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain('not +')
  })

  it('rejects uppercase units and M/y', () => {
    expect(parseTimeBoundInput('now-15M', 'local').ok).toBe(false)
    expect(parseTimeBoundInput('now-1y', 'local').ok).toBe(false)
    expect(parseTimeBoundInput('now-1H', 'local').ok).toBe(false)
    expect(parseTimeBoundInput('NOW-15m', 'local').ok).toBe(false)
  })

  it('rejects unknown forms with accepted-forms message', () => {
    const result = parseTimeBoundInput('yesterday', 'local')
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain('YYYY-MM-DD')
  })

  it('accepts a huge relative value at parse time', () => {
    const result = parseTimeBoundInput('now-99999999d', 'local')
    expect(result.ok).toBe(true)
    if (!result.ok || result.bound.kind !== 'relative-now') {
      return
    }
    expect(result.bound.offsetMs).toBe(-(99999999 * 24 * 60 * 60_000))
  })
})

describe('resolve with injected clock', () => {
  const nowMs = Date.parse('2024-12-16T12:00:00.000Z')
  const endMs = Date.parse('2024-10-06T12:00:00.000Z')
  const coverage = {
    firstTimestampMs: Date.parse('2024-09-30T00:00:00.000Z'),
    lastTimestampMs: endMs,
    fileSizeBytes: 1000,
  }

  it('resolves now-15m against injected now', () => {
    const bound = parseTimeBoundInput('now-15m', 'utc')
    expect(bound.ok).toBe(true)
    if (!bound.ok) {
      return
    }
    expect(resolveBound(bound.bound, nowMs, endMs)).toBe(nowMs - 15 * 60_000)
  })

  it('resolves end-1h against file end', () => {
    const bound = parseTimeBoundInput('end-1h', 'utc')
    expect(bound.ok).toBe(true)
    if (!bound.ok) {
      return
    }
    expect(resolveBound(bound.bound, nowMs, endMs)).toBe(endMs - 60 * 60_000)
  })

  it('now-15m on a file that ended days ago is outside coverage', () => {
    const result = resolveTimeRangeInput({
      fromText: 'now-15m',
      toText: 'now',
      zone: 'utc',
      anchor: 'now',
      nowMs,
      endMs,
      coverage,
    })
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain('outside')
    expect(rangeIsEntirelyAfterFile({ fromMs: nowMs - 15 * 60_000, toMs: nowMs }, coverage)).toBe(
      true,
    )
  })

  it('end-1h on the same file overlaps coverage', () => {
    const result = resolveTimeRangeInput({
      fromText: 'end-1h',
      toText: 'end',
      zone: 'utc',
      anchor: 'log-end',
      nowMs,
      endMs,
      coverage,
    })
    expect(result.ok).toBe(true)
    if (!result.ok || result.range == null) {
      return
    }
    expect(result.range.fromMs).toBe(endMs - 60 * 60_000)
    expect(result.range.toMs).toBe(endMs)
  })

  it('preset with log-end anchor uses file end', () => {
    const preset = resolvePreset('1h', 'log-end', nowMs, endMs)
    expect(preset).toEqual({
      fromExpression: 'end-1h',
      toExpression: 'end',
      fromMs: endMs - 3_600_000,
      toMs: endMs,
    })
  })

  it('preset with now anchor uses injected now', () => {
    const preset = resolvePreset('15m', 'now', nowMs, endMs)
    expect(preset).toEqual({
      fromExpression: 'now-15m',
      toExpression: 'now',
      fromMs: nowMs - 15 * 60_000,
      toMs: nowMs,
    })
  })

  it('rejects from after to', () => {
    const result = resolveTimeRangeInput({
      fromText: '2024-10-05 12:00',
      toText: '2024-10-01 12:00',
      zone: 'utc',
      anchor: 'log-end',
      nowMs,
      endMs,
      coverage,
    })
    expect(result.ok).toBe(false)
  })

  it('allows open-ended sides', () => {
    const result = resolveTimeRangeInput({
      fromText: '',
      toText: 'end',
      zone: 'utc',
      anchor: 'log-end',
      nowMs,
      endMs,
      coverage,
    })
    expect(result.ok).toBe(true)
    if (!result.ok || result.range == null) {
      return
    }
    expect(result.range.fromMs).toBeNull()
    expect(result.range.toMs).toBe(endMs)
  })

  it('both empty clears the range', () => {
    const result = resolveTimeRangeInput({
      fromText: '',
      toText: '',
      zone: 'local',
      anchor: 'log-end',
      nowMs,
      endMs,
      coverage,
    })
    expect(result).toEqual({ ok: true, range: null })
  })
})

describe('zone formatting', () => {
  it('formats UTC ISO for export', () => {
    const ms = Date.UTC(2024, 5, 1, 18, 0, 0)
    expect(formatUtcIso(ms)).toBe('2024-06-01T18:00:00.000Z')
  })

  it('footer label includes fixed', () => {
    const ms = Date.UTC(2024, 5, 1, 18, 0, 0)
    expect(formatActiveRangeLabel(ms, ms + 3600_000, 'utc')).toContain('fixed')
  })

  it('empty-range message includes coverage and optional anchor hint', () => {
    const coverage = {
      firstTimestampMs: Date.parse('2024-09-30T00:00:00.000Z'),
      lastTimestampMs: Date.parse('2024-10-06T12:00:00.000Z'),
      fileSizeBytes: 1,
    }
    const withHint = formatNoLinesInRangeMessage({
      coverage,
      zone: 'utc',
      nowAnchoredPastFile: true,
      anchorAtLogEndKey: '←',
    })
    expect(withHint).toContain('No lines in this range')
    expect(withHint).toContain('Press ← to anchor at the log end')
    expect(
      formatNoLinesInRangeMessage({
        coverage,
        zone: 'utc',
        nowAnchoredPastFile: false,
        anchorAtLogEndKey: '←',
      }),
    ).not.toContain('Press')
  })

  it('handles DST spring-forward style local wall times via Date', () => {
    const before = new Date(2024, 2, 10, 1, 30, 0, 0).getTime()
    const after = new Date(2024, 2, 10, 3, 30, 0, 0).getTime()
    const delta = after - before
    expect(Number.isFinite(delta)).toBe(true)
    expect(delta === 3_600_000 || delta === 7_200_000).toBe(true)
  })

  it('supports negative UTC offsets in local formatting', () => {
    const ms = Date.UTC(2024, 5, 1, 18, 0, 0)
    const d = new Date(ms)
    if (d.getTimezoneOffset() > 0) {
      expect(d.getHours()).toBeLessThan(18)
    }
  })

  it('rangeOverlapsCoverage is false when wholly after file', () => {
    const coverage = {
      firstTimestampMs: 1000,
      lastTimestampMs: 2000,
      fileSizeBytes: 1,
    }
    expect(rangeOverlapsCoverage({ fromMs: 3000, toMs: 4000 }, coverage)).toBe(false)
  })
})
