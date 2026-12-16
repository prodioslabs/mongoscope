import { type FooterChip, type Shortcut } from './types'

/** Shared open-dialog shortcut used on Slow Queries and Logs (static). */
export const LOG_TIME_RANGE_OPEN_SHORTCUT: Shortcut = {
  keys: 'b',
  helpLabel:
    'Static: time range (absolute, now-/end- expressions, or presets). Resolves once when applied (does not slide). Live: switch to Static first.',
  footerLabel: 'time range',
  bindings: [{ key: 'b', cmd: 'log-time-range.open' }],
}

export const LOG_TIME_RANGE_CLEAR_SHORTCUT: Shortcut = {
  keys: 'x',
  helpLabel: 'Clear the active static time range (Logs; in Slow Queries use the dialog All / x)',
  footerLabel: 'clear range',
  bindings: [{ key: 'x', cmd: 'log-time-range.clear' }],
}

export const LOG_TIME_RANGE_DIALOG_FOOTER: FooterChip[] = [
  { keys: 'tab', label: 'rows' },
  { keys: '←→', label: 'change' },
  { keys: 'enter', label: 'apply' },
  { keys: 'x', label: 'clear' },
  { keys: 'esc', label: 'cancel' },
]

export const LOG_TIME_RANGE_CHIP: FooterChip = {
  keys: 'b',
  label: 'time range',
  segments: [{ key: 'b', text: 'time range' }],
}
