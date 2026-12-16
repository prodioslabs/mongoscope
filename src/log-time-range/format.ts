import type { AppliedLogTimeRange, LogFileCoverage, TimeZoneMode } from './types'

/**
 * Format epoch ms in the selected display zone as `YYYY-MM-DD HH:mm:ss`.
 */
export function formatDateTimeInZone(ms: number, zone: TimeZoneMode): string {
  if (!Number.isFinite(ms)) {
    return '—'
  }
  const d = new Date(ms)
  if (zone === 'utc') {
    return formatParts(
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds(),
    )
  }
  return formatParts(
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
  )
}

/** Compact chip label: `MM-DD HH:mm`. */
export function formatDateTimeShortInZone(ms: number, zone: TimeZoneMode): string {
  if (!Number.isFinite(ms)) {
    return '—'
  }
  const d = new Date(ms)
  if (zone === 'utc') {
    const mo = String(d.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(d.getUTCDate()).padStart(2, '0')
    const hh = String(d.getUTCHours()).padStart(2, '0')
    const mi = String(d.getUTCMinutes()).padStart(2, '0')
    return `${mo}-${dd} ${hh}:${mi}`
  }
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mo}-${dd} ${hh}:${mi}`
}

/** UTC ISO-8601 with milliseconds and Z (export metadata). */
export function formatUtcIso(ms: number): string {
  if (!Number.isFinite(ms)) {
    return '—'
  }
  return new Date(ms).toISOString()
}

/** @deprecated Prefer formatDateTimeInZone — kept for callers during migration. */
export function formatLocalDateTime(ms: number): string {
  return formatDateTimeInZone(ms, 'local')
}

/** @deprecated Prefer formatDateTimeShortInZone. */
export function formatLocalDateTimeShort(ms: number): string {
  return formatDateTimeShortInZone(ms, 'local')
}

export function formatShortTimeZoneName(ms: number = Date.now()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(
    new Date(ms),
  )
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? ''
}

/**
 * Footer / status: resolved range + `fixed` so it is clear the window does not slide.
 */
export function formatActiveRangeLabel(
  fromMs: number | null,
  toMs: number | null,
  zone: TimeZoneMode = 'local',
): string {
  const from = fromMs == null ? '…' : formatDateTimeShortInZone(fromMs, zone)
  const to = toMs == null ? '…' : formatDateTimeShortInZone(toMs, zone)
  return `${from}→${to} fixed`
}

export function formatCoverageSpan(coverage: LogFileCoverage, zone: TimeZoneMode): string {
  return `${formatDateTimeInZone(coverage.firstTimestampMs, zone)} to ${formatDateTimeInZone(coverage.lastTimestampMs, zone)}`
}

/**
 * Empty / out-of-coverage copy. When the range was now-anchored and sits after the file,
 * include a key hint to switch anchor to log end.
 */
export function formatNoLinesInRangeMessage(input: {
  coverage: LogFileCoverage
  zone: TimeZoneMode
  nowAnchoredPastFile: boolean
  anchorAtLogEndKey: string
}): string {
  const span = formatCoverageSpan(input.coverage, input.zone)
  const base = `No lines in this range. The file covers ${span}.`
  if (input.nowAnchoredPastFile) {
    return `${base} Press ${input.anchorAtLogEndKey} to anchor at the log end`
  }
  return base
}

export function formatResolvedPreview(range: AppliedLogTimeRange): {
  expressions: string
  local: string
  utc: string
} {
  const fromExpr = range.fromExpression === '' ? '(open)' : range.fromExpression
  const toExpr = range.toExpression === '' ? '(open)' : range.toExpression
  return {
    expressions: `${fromExpr} → ${toExpr}`,
    local: `${formatBoundDisplay(range.fromMs, 'local')} → ${formatBoundDisplay(range.toMs, 'local')}`,
    utc: `${formatBoundDisplay(range.fromMs, 'utc')} → ${formatBoundDisplay(range.toMs, 'utc')}`,
  }
}

function formatBoundDisplay(ms: number | null, zone: TimeZoneMode): string {
  if (ms == null) {
    return '…'
  }
  return formatDateTimeInZone(ms, zone)
}

function formatParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): string {
  const yyyy = String(year)
  const mo = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  const hh = String(hour).padStart(2, '0')
  const mi = String(minute).padStart(2, '0')
  const ss = String(second).padStart(2, '0')
  return `${yyyy}-${mo}-${dd} ${hh}:${mi}:${ss}`
}
