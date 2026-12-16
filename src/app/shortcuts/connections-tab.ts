import { type FooterChip, type Shortcut, toFooter } from './types'

/**
 * DbSelector + connections dialog. `c` opens the dialog when saved connections
 * exist (Live Ops / Replication / Indexes always; Slow Queries / Logs when
 * live or connecting). Empty state uses an inline add form (no `c`): Esc leaves
 * fields so Tab / 1–5 work; `a` re-focuses the form.
 */
export const INLINE_ADD_CONNECTION_REFOCUS_KEY = 'a' as const

/** Form layer binds this; keep out of `CONNECTIONS_TAB_SHORTCUTS` so DbSelector `toBindings` stays `c`-only. */
export const INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT = {
  keys: INLINE_ADD_CONNECTION_REFOCUS_KEY,
  helpLabel: 'Focus inline add form (empty state, after Esc)',
  footerLabel: 'add',
  bindings: [{ key: INLINE_ADD_CONNECTION_REFOCUS_KEY, cmd: 'connection-add.refocus' }],
} satisfies Shortcut

export const INLINE_ADD_CONNECTION_REFOCUS_FOOTER = toFooter([
  INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT,
])

export const CONNECTIONS_TAB_SHORTCUTS: readonly Shortcut[] = [
  {
    keys: 'c',
    helpLabel: 'Open connections dialog (switch / manage / add)',
    footerLabel: 'connections',
    bindings: [{ key: 'c', cmd: 'connections.open-manage' }],
  },
  {
    keys: '↑/↓ / j/k',
    helpLabel: 'Navigate connections (in dialog)',
    bindings: [],
  },
  {
    keys: 'enter',
    helpLabel: 'Select connection (in dialog)',
    bindings: [],
  },
  {
    keys: 'a',
    helpLabel: 'Add connection (in dialog)',
    bindings: [],
  },
  {
    keys: INLINE_ADD_CONNECTION_REFOCUS_KEY,
    helpLabel: INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT.helpLabel,
    bindings: [],
  },
  {
    keys: 'e',
    helpLabel: 'Edit connection (in dialog)',
    bindings: [],
  },
  {
    keys: 'd',
    helpLabel: 'Delete connection (in dialog)',
    bindings: [],
  },
  {
    keys: 'esc',
    helpLabel: 'Close connections dialog',
    bindings: [],
  },
  {
    keys: 'esc',
    helpLabel: 'Leave inline add form fields (empty state; then Tab / 1–5 navigate)',
    bindings: [],
  },
]

export const CONNECTIONS_TAB_FOOTER: FooterChip[] = [{ keys: 'c', label: 'connections' }]
