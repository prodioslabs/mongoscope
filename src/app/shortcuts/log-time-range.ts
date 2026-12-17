import { type FooterChip, type Shortcut, toFooter } from './types'

/** Shared open-dialog shortcut used on Slow Queries and Logs (static). */
export const LOG_TIME_RANGE_OPEN_SHORTCUT = {
  keys: 'b',
  helpLabel:
    'Static: time range (absolute, now-/end- expressions, or presets). Resolves once when applied (does not slide). Live: switch to Static first.',
  footerLabel: 'time range',
  bindings: [{ key: 'b', cmd: 'log-time-range.open' }],
} satisfies Shortcut

export const LOG_TIME_RANGE_CLEAR_SHORTCUT = {
  keys: 'x',
  helpLabel: 'Clear the active static time range (Logs; in Slow Queries use the dialog All / x)',
  footerLabel: 'clear range',
  bindings: [{ key: 'x', cmd: 'log-time-range.clear' }],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_ROWS_SHORTCUT = {
  keys: 'tab',
  helpLabel: 'Move between From / To / Presets / Relative to / Zone rows',
  footerLabel: 'rows',
  bindings: [
    { key: 'shift+tab', cmd: 'log-time-range.row-prev' },
    { key: 'tab', cmd: 'log-time-range.row-next' },
    { key: 'up', cmd: 'log-time-range.row-prev' },
    { key: 'down', cmd: 'log-time-range.row-next' },
  ],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_CHANGE_SHORTCUT = {
  keys: '←→',
  helpLabel: 'Cycle preset / Relative to / Zone when that row is focused',
  footerLabel: 'change',
  bindings: [
    { key: 'left', cmd: 'log-time-range.sel-prev' },
    { key: 'right', cmd: 'log-time-range.sel-next' },
  ],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_APPLY_SHORTCUT = {
  keys: 'enter',
  helpLabel: 'Apply selected preset or resolved From/To range',
  footerLabel: 'apply',
  bindings: [
    { key: 'return', cmd: 'log-time-range.apply' },
    { key: 'enter', cmd: 'log-time-range.apply' },
  ],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_CLEAR_SHORTCUT = {
  keys: 'x',
  helpLabel: 'Clear range (apply All)',
  footerLabel: 'clear',
  bindings: [{ key: 'x', cmd: 'log-time-range.clear' }],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_CANCEL_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Cancel time range dialog',
  footerLabel: 'cancel',
  bindings: [{ key: 'escape', cmd: 'log-time-range.cancel' }],
} satisfies Shortcut

export const LOG_TIME_RANGE_DIALOG_SHORTCUTS = [
  LOG_TIME_RANGE_DIALOG_ROWS_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_CHANGE_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_APPLY_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_CLEAR_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_CANCEL_SHORTCUT,
] as const satisfies readonly Shortcut[]

export const LOG_TIME_RANGE_DIALOG_FOOTER: FooterChip[] = toFooter(LOG_TIME_RANGE_DIALOG_SHORTCUTS)

/** Inline dialog hint derived from footer chips (single source of truth). */
export const LOG_TIME_RANGE_DIALOG_HINT = LOG_TIME_RANGE_DIALOG_FOOTER.map(
  (chip) => `${chip.keys} ${chip.label}`,
).join(' · ')

const LOG_TIME_RANGE_DIALOG_BLUR_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Blur From/To field (stay in dialog)',
  bindings: [
    { key: 'escape', cmd: 'log-time-range.blur' },
    { key: 'tab', cmd: 'log-time-range.blur' },
  ],
} satisfies Shortcut

const LOG_TIME_RANGE_DIALOG_SUBMIT_WHILE_EDITING_SHORTCUT = {
  keys: 'enter',
  helpLabel: 'Apply From/To while editing a field',
  bindings: [
    { key: 'return', cmd: 'log-time-range.submit-while-editing' },
    { key: 'enter', cmd: 'log-time-range.submit-while-editing' },
  ],
} satisfies Shortcut

export const LOG_TIME_RANGE_DIALOG_EDITING_SHORTCUTS = [
  LOG_TIME_RANGE_DIALOG_BLUR_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_SUBMIT_WHILE_EDITING_SHORTCUT,
] as const satisfies readonly Shortcut[]

export const LOG_TIME_RANGE_CHIP: FooterChip = {
  keys: 'b',
  label: 'time range',
  segments: [{ key: 'b', text: 'time range' }],
}
