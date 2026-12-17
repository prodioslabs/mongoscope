import type { ParseTimeBoundResult, ParsedTimeBound, TimeZoneMode } from './types'
import { TIME_BOUND_ACCEPTED_FORMS } from './types'

const ABSOLUTE_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/

/** Relative: now | now-<n><unit> | end | end-<n><unit> — units s|m|h|d|w lowercase only. */
const RELATIVE_RE = /^(now|end)(?:-(\d+)([smhdw]))?$/

const UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 60 * 60_000,
  d: 24 * 60 * 60_000,
  w: 7 * 24 * 60 * 60_000,
}

/**
 * Parse one From/To field. Does not read the clock — absolute times use `zone`
 * (unless the string carries Z / ±offset). Relative forms stay symbolic until resolve.
 */
export function parseTimeBoundInput(text: string, zone: TimeZoneMode): ParseTimeBoundResult {
  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return { ok: true, bound: { kind: 'empty' } }
  }

  const relative = tryParseRelative(trimmed)
  if (relative != null) {
    return relative
  }

  const iso = tryParseIsoWithZone(trimmed)
  if (iso != null) {
    return iso
  }

  const absolute = tryParseAbsolute(trimmed, zone)
  if (absolute != null) {
    return absolute
  }

  return {
    ok: false,
    error: `unrecognized time — use ${TIME_BOUND_ACCEPTED_FORMS}`,
  }
}

function tryParseRelative(trimmed: string): ParseTimeBoundResult | null {
  // Reject uppercase units / now+ / M / y early with a clear message.
  if (/^(now|end)\+/i.test(trimmed)) {
    return {
      ok: false,
      error: `relative times only support now-<n><unit> or end-<n><unit> (not +) — use ${TIME_BOUND_ACCEPTED_FORMS}`,
    }
  }
  if (/^(now|end)-\d+[A-Z]/.test(trimmed) || /^(now|end)-\d+[My]/.test(trimmed)) {
    return {
      ok: false,
      error: `units must be lowercase s, m, h, d, or w — use ${TIME_BOUND_ACCEPTED_FORMS}`,
    }
  }
  if (/^(NOW|END)/.test(trimmed) || /^(now|end)-\d+[SMHDW]/.test(trimmed)) {
    return {
      ok: false,
      error: `use lowercase now/end and units s|m|h|d|w — use ${TIME_BOUND_ACCEPTED_FORMS}`,
    }
  }

  const match = RELATIVE_RE.exec(trimmed)
  if (match == null) {
    if (/^(now|end)/i.test(trimmed)) {
      return {
        ok: false,
        error: `invalid relative time — use ${TIME_BOUND_ACCEPTED_FORMS}`,
      }
    }
    return null
  }

  const base = match[1] as 'now' | 'end'
  const amountText = match[2]
  const unit = match[3]
  let offsetMs = 0
  if (amountText != null && unit != null) {
    const amount = Number(amountText)
    const unitMs = UNIT_MS[unit]
    if (!Number.isFinite(amount) || unitMs == null) {
      return {
        ok: false,
        error: `invalid relative time — use ${TIME_BOUND_ACCEPTED_FORMS}`,
      }
    }
    offsetMs = -(amount * unitMs)
  }

  const bound: ParsedTimeBound =
    base === 'now' ? { kind: 'relative-now', offsetMs } : { kind: 'relative-end', offsetMs }
  return { ok: true, bound }
}

/**
 * ISO-8601 with Z or ±HH:MM (or ±HHMM). Zone on the string overrides the selected zone.
 */
function tryParseIsoWithZone(trimmed: string): ParseTimeBoundResult | null {
  // Require a timezone designator so bare "2024-01-01T12:00:00" is not silently local via Date.parse.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    return null
  }
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) {
    return {
      ok: false,
      error: `invalid ISO timestamp — use ${TIME_BOUND_ACCEPTED_FORMS}`,
    }
  }
  return { ok: true, bound: { kind: 'absolute', ms } }
}

function tryParseAbsolute(trimmed: string, zone: TimeZoneMode): ParseTimeBoundResult | null {
  const match = ABSOLUTE_LOCAL_RE.exec(trimmed)
  if (match == null) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const hadSeconds = match[6] != null
  const second = hadSeconds ? Number(match[6]) : 0

  if (month < 1 || month > 12) {
    return { ok: false, error: 'month must be 01–12' }
  }
  if (day < 1 || day > 31) {
    return { ok: false, error: 'day must be 01–31' }
  }
  if (hour > 23) {
    return { ok: false, error: 'hour must be 00–23' }
  }
  if (minute > 59) {
    return { ok: false, error: 'minute must be 00–59' }
  }
  if (hadSeconds && second > 59) {
    return { ok: false, error: 'second must be 00–59' }
  }

  // Without seconds → :00 on both from and to (inclusive boundary rule).
  const ms =
    zone === 'utc'
      ? Date.UTC(year, month - 1, day, hour, minute, second, 0)
      : new Date(year, month - 1, day, hour, minute, second, 0).getTime()

  if (!Number.isFinite(ms)) {
    return { ok: false, error: 'not a valid date/time' }
  }

  if (zone === 'local') {
    const date = new Date(ms)
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      date.getHours() !== hour ||
      date.getMinutes() !== minute ||
      date.getSeconds() !== second
    ) {
      return { ok: false, error: 'not a valid local date/time' }
    }
  } else {
    const date = new Date(ms)
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day ||
      date.getUTCHours() !== hour ||
      date.getUTCMinutes() !== minute ||
      date.getUTCSeconds() !== second
    ) {
      return { ok: false, error: 'not a valid UTC date/time' }
    }
  }

  return { ok: true, bound: { kind: 'absolute', ms } }
}
