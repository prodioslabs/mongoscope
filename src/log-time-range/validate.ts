import type { LogFileCoverage, LogTimeRange } from './types'

export function rangeOverlapsCoverage(range: LogTimeRange, coverage: LogFileCoverage): boolean {
  const rangeStart = range.fromMs ?? Number.NEGATIVE_INFINITY
  const rangeEnd = range.toMs ?? Number.POSITIVE_INFINITY
  return rangeStart <= coverage.lastTimestampMs && rangeEnd >= coverage.firstTimestampMs
}

/** True when a finite timestamp falls inside the inclusive range. */
export function timestampInRange(timestampMs: number, range: LogTimeRange): boolean {
  if (!Number.isFinite(timestampMs)) {
    return false
  }
  if (range.fromMs != null && timestampMs < range.fromMs) {
    return false
  }
  if (range.toMs != null && timestampMs > range.toMs) {
    return false
  }
  return true
}

/** Resolved range sits entirely after the file's newest timestamp. */
export function rangeIsEntirelyAfterFile(range: LogTimeRange, coverage: LogFileCoverage): boolean {
  const start = range.fromMs ?? Number.NEGATIVE_INFINITY
  return start > coverage.lastTimestampMs
}
