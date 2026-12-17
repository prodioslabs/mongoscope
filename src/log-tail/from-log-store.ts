import type { LogStore } from '../parser'
import { severityLabel } from '../parser'
import type { TailLogLine } from './types'

/**
 * Convert an indexed {@link LogStore} into oldest-first {@link TailLogLine} rows
 * (same order as the following ring) for the Logs tab when a static time range
 * is active.
 */
export function tailLinesFromLogStore(store: LogStore): TailLogLine[] {
  const lines: TailLogLine[] = []
  for (let row = 0; row < store.rowCount; row++) {
    const entry = store.getEntry(row)
    lines.push({
      timestamp: entry.timestamp,
      severity: entry.severity,
      severityLabel: severityLabel(entry.severity),
      component: entry.component,
      id: entry.id,
      ctx: entry.ctx,
      msg: entry.msg,
      namespace: null,
      durationMillis: null,
      planSummary: null,
      kind: entry.kind,
    })
  }
  return lines
}
