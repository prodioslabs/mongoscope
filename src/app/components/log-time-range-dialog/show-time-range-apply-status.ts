import {
  formatActiveRangeLabel,
  formatNoLinesInRangeMessage,
  probeLogFileCoverage,
  rangeIsEntirelyAfterFile,
  type AppliedLogTimeRange,
} from '../../../log-time-range'
import { resolveLogReadPath, useSession } from '../../stores/session'
import { LOG_TIME_RANGE_ANCHOR_HINT_KEY } from './log-time-range-anchor-hint'

/**
 * Footer status after `setLogTimeRange` settles (clear / empty / cap / untimed / label).
 * Shared by Slow Queries and Logs so the copy stays one path.
 */
export async function showTimeRangeApplyStatus(
  range: AppliedLogTimeRange | null,
  showTransientStatus: (message: string) => void,
): Promise<void> {
  const meta = useSession.getState().logTimeRangeMeta
  if (range == null) {
    showTransientStatus('time range cleared')
    return
  }
  if (meta?.emptyMatch) {
    const state = useSession.getState()
    const path = resolveLogReadPath(state.logPath, state.elevatedTempPath)
    const coverage = path != null ? await probeLogFileCoverage(path) : null
    if (coverage != null) {
      showTransientStatus(
        formatNoLinesInRangeMessage({
          coverage,
          zone: range.zone,
          nowAnchoredPastFile:
            (range.anchor === 'now' || range.fromExpression.startsWith('now')) &&
            rangeIsEntirelyAfterFile(range, coverage),
          anchorAtLogEndKey: LOG_TIME_RANGE_ANCHOR_HINT_KEY,
        }),
      )
    } else {
      showTransientStatus('No lines in this range.')
    }
    return
  }
  if (meta?.truncatedByByteCap) {
    showTransientStatus('time range truncated to last 128MiB')
    return
  }
  if (meta != null && meta.untimedLineCount > 0) {
    showTransientStatus(`${meta.untimedLineCount} lines without timestamps skipped`)
    return
  }
  showTransientStatus(`range ${formatActiveRangeLabel(range.fromMs, range.toMs, range.zone)}`)
}
