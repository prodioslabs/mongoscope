import { LOG_TIME_RANGE_CHIP, LOG_TIME_RANGE_OPEN_SHORTCUT } from './log-time-range'
import { type FooterChip, type Shortcut, toFooter } from './types'

export const SLOW_QUERIES_SHORTCUTS: readonly Shortcut[] = [
  {
    keys: '↑/↓ / j/k',
    helpLabel: 'Navigate rows',
    footerLabel: 'navigate',
    footerKeys: '↑↓/jk',
    bindings: [
      { key: 'up', cmd: 'slow-queries.move-up' },
      { key: 'k', cmd: 'slow-queries.move-up' },
      { key: 'down', cmd: 'slow-queries.move-down' },
      { key: 'j', cmd: 'slow-queries.move-down' },
    ],
  },
  {
    keys: 'enter',
    helpLabel: 'Open query details',
    footerLabel: 'details',
    bindings: [
      { key: 'enter', cmd: 'slow-queries.open-details' },
      { key: 'return', cmd: 'slow-queries.open-details' },
    ],
  },
  {
    keys: 'enter then i',
    helpLabel: 'Jump to Indexes for this namespace / suggested index (from query details)',
    bindings: [],
  },
  {
    keys: 'c',
    helpLabel: 'Sort by count',
    bindings: [{ key: 'c', cmd: 'slow-queries.sort-count' }],
  },
  {
    keys: 'a',
    helpLabel: 'Sort by avg ms',
    bindings: [{ key: 'a', cmd: 'slow-queries.sort-avg' }],
  },
  {
    keys: 'p',
    helpLabel: 'Sort by plan',
    bindings: [{ key: 'p', cmd: 'slow-queries.sort-plan' }],
  },
  {
    keys: 'g',
    helpLabel:
      'Sort by regression score (static only; low-confidence patterns stay at the bottom)',
    bindings: [{ key: 'g', cmd: 'slow-queries.sort-regression' }],
  },
  {
    keys: 's',
    helpLabel:
      'Static: log tail size (last N lines; clears an active time range). Live: profiler sample window (newest system.profile docs — 10k / 25k / 50k / 100k / 250k / custom)',
    footerLabel: 'samples',
    bindings: [{ key: 's', cmd: 'slow-queries.open-tail' }],
  },
  LOG_TIME_RANGE_OPEN_SHORTCUT,
  {
    keys: 'l',
    helpLabel: 'Toggle Static log file / Live system.profile (when a connection is selected)',
    footerLabel: 'source',
    bindings: [{ key: 'l', cmd: 'slow-queries.toggle-source' }],
  },
  {
    keys: 'e',
    helpLabel: 'Live only: enable profiler for selected DB (confirm — profile:1 + slowms)',
    footerLabel: 'enable',
    bindings: [{ key: 'e', cmd: 'slow-queries.enable-open' }],
  },
  {
    keys: '[ / ]',
    helpLabel: 'Live only: previous / next database',
    footerLabel: 'db',
    footerKeys: '[]',
    bindings: [
      { key: '[', cmd: 'slow-queries.prev-database' },
      { key: ']', cmd: 'slow-queries.next-database' },
    ],
  },
  {
    keys: 'x',
    helpLabel: 'Export patterns (JSON / CSV / Markdown)',
    footerLabel: 'export',
    bindings: [{ key: 'x', cmd: 'slow-queries.export-open' }],
  },
]

const openTailShortcut = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
  shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.open-tail'),
)!
const cycleDatabaseShortcut = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
  shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.prev-database'),
)!
const enableShortcut = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
  shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.enable-open'),
)!
const sourceShortcut = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
  shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.toggle-source'),
)!
const exportShortcut = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
  shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.export-open'),
)!

/** Display key for open-tail / sample-window (status chips, footers). */
export const SLOW_QUERIES_OPEN_TAIL_KEYS = openTailShortcut.keys
/** Display key for live db cycle (status chips, footers). */
export const SLOW_QUERIES_CYCLE_DATABASE_KEYS =
  cycleDatabaseShortcut.footerKeys ?? cycleDatabaseShortcut.keys
/** Display key for Static ↔ Live toggle (status chips). */
export const SLOW_QUERIES_TOGGLE_SOURCE_KEYS = sourceShortcut.keys

const sortCountAvgPlanChip: FooterChip = {
  keys: 'c/a/p/g',
  label: 'sort count/avg/plan/regr',
  segments: [
    { key: '', text: 'sort ' },
    { key: 'c', text: 'count' },
    { key: '', text: '/' },
    { key: 'a', text: 'avg' },
    { key: '', text: '/' },
    { key: 'p', text: 'plan' },
    { key: '', text: '/' },
    { key: 'g', text: 'regr' },
  ],
}

const exportChip: FooterChip = toFooter([exportShortcut])[0]!
const tailSizeChip: FooterChip = { keys: SLOW_QUERIES_OPEN_TAIL_KEYS, label: 'tail size' }

export const SLOW_QUERIES_STATIC_FOOTER: FooterChip[] = [
  ...toFooter([SLOW_QUERIES_SHORTCUTS[0]!]),
  sortCountAvgPlanChip,
  LOG_TIME_RANGE_CHIP,
  tailSizeChip,
  exportChip,
]

export const SLOW_QUERIES_LIVE_FOOTER: FooterChip[] = [
  ...toFooter([SLOW_QUERIES_SHORTCUTS[0]!]),
  sortCountAvgPlanChip,
  ...toFooter([cycleDatabaseShortcut, enableShortcut, openTailShortcut, sourceShortcut]),
  exportChip,
]

export const SLOW_QUERIES_ENABLE_CONFIRM_FOOTER: FooterChip[] = [
  { keys: 'enter', label: 'confirm' },
  { keys: 'esc', label: 'cancel' },
]

export const SLOW_QUERIES_TAIL_DIALOG_FOOTER: FooterChip[] = [
  { keys: '↑↓/jk', label: 'navigate' },
  { keys: 'enter', label: 'apply' },
  { keys: 'i', label: 'custom' },
  { keys: 'esc', label: 'cancel' },
]

export const SLOW_QUERIES_EXPORT_DIALOG_FOOTER: FooterChip[] = [
  { keys: 'tab', label: 'focus' },
  { keys: '←→/jk', label: 'format' },
  { keys: 'enter', label: 'export' },
  { keys: 'esc', label: 'cancel' },
]

export const SLOW_QUERIES_EXPORT_OVERWRITE_FOOTER: FooterChip[] = [
  { keys: 'enter', label: 'overwrite' },
  { keys: 'esc', label: 'back' },
]
