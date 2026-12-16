/** Inclusive resolved instants. Null end = open on that side. */
export type LogTimeRange = {
  fromMs: number | null
  toMs: number | null
}

export type LogFileCoverage = {
  firstTimestampMs: number
  lastTimestampMs: number
  fileSizeBytes: number
}

/** How absolute `YYYY-MM-DD HH:mm[:ss]` (no zone suffix) is interpreted. */
export type TimeZoneMode = 'local' | 'utc'

/** Default for preset duration anchors (text `now` / `end` ignore this). */
export type TimeRangeAnchor = 'log-end' | 'now'

export type TimeRangePresetId = '15m' | '1h' | '6h' | '24h' | '7d' | 'all'

export const TIME_RANGE_PRESETS: readonly {
  id: TimeRangePresetId
  label: string
  durationMs: number | null
}[] = [
  { id: '15m', label: 'last 15 minutes', durationMs: 15 * 60_000 },
  { id: '1h', label: 'last 1 hour', durationMs: 60 * 60_000 },
  { id: '6h', label: 'last 6 hours', durationMs: 6 * 60 * 60_000 },
  { id: '24h', label: 'last 24 hours', durationMs: 24 * 60 * 60_000 },
  { id: '7d', label: 'last 7 days', durationMs: 7 * 24 * 60 * 60_000 },
  { id: 'all', label: 'all (clear range)', durationMs: null },
] as const

/** Session-applied range: expressions kept so reopening the dialog re-resolves. */
export type AppliedLogTimeRange = {
  fromExpression: string
  toExpression: string
  fromMs: number | null
  toMs: number | null
  zone: TimeZoneMode
  anchor: TimeRangeAnchor
}

export type ParsedTimeBound =
  | { kind: 'empty' }
  | { kind: 'absolute'; ms: number }
  | { kind: 'relative-now'; offsetMs: number }
  | { kind: 'relative-end'; offsetMs: number }

export type ParseTimeBoundResult =
  | { ok: true; bound: ParsedTimeBound }
  | { ok: false; error: string }

export type ResolveTimeRangeResult =
  | {
      ok: true
      range: AppliedLogTimeRange | null
    }
  | { ok: false; error: string }

export const TIME_BOUND_ACCEPTED_FORMS =
  'YYYY-MM-DD HH:mm[:ss], ISO-8601 with Z/offset, now, now-<n>s|m|h|d|w, end, end-<n>s|m|h|d|w, or empty'

/** Boundary rule shown in the dialog. */
export const TIME_RANGE_BOUNDARY_RULE = 'Both ends inclusive. A time without seconds means :00.'
