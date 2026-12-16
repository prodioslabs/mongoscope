import { type FooterChip, type Shortcut, toFooter } from './types'

/**
 * DbSelector + connections dialog. `c` opens the dialog when saved connections
 * exist (Live Ops / Replication / Indexes always; Slow Queries / Logs when
 * live or connecting). Empty state uses an inline add form (no `c`): Esc leaves
 * fields so Tab / 1–5 work; `a` re-focuses the form.
 *
 * Dialog list bindings live on `CONNECTIONS_DIALOG_LIST_SHORTCUTS` (not
 * `CONNECTIONS_TAB_SHORTCUTS`) so DbSelector `toBindings` stays `c`-only.
 */

export const CONNECTIONS_OPEN_MANAGE_SHORTCUT = {
  keys: 'c',
  helpLabel: 'Open connections dialog (switch / manage / add)',
  footerLabel: 'connections',
  bindings: [{ key: 'c', cmd: 'connections.open-manage' }],
} satisfies Shortcut

const CONNECTIONS_DIALOG_NAVIGATE_SHORTCUT = {
  keys: '↑/↓ / j/k',
  helpLabel: 'Navigate connections (in dialog)',
  footerLabel: 'navigate',
  footerKeys: '↑↓/jk',
  bindings: [
    { key: 'up', cmd: 'connections.move-up' },
    { key: 'k', cmd: 'connections.move-up' },
    { key: 'down', cmd: 'connections.move-down' },
    { key: 'j', cmd: 'connections.move-down' },
  ],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_SELECT_SHORTCUT = {
  keys: 'enter',
  helpLabel: 'Select connection (in dialog)',
  footerLabel: 'select',
  bindings: [
    { key: 'return', cmd: 'connections.select' },
    { key: 'enter', cmd: 'connections.select' },
  ],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_ADD_SHORTCUT = {
  keys: 'a',
  helpLabel: 'Add connection (in dialog)',
  footerLabel: 'add',
  bindings: [
    { key: 'a', cmd: 'connections.add' },
    { key: 'n', cmd: 'connections.add' },
  ],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_EDIT_SHORTCUT = {
  keys: 'e',
  helpLabel: 'Edit connection (in dialog)',
  footerLabel: 'edit',
  bindings: [{ key: 'e', cmd: 'connections.edit' }],
} satisfies Shortcut

const CONNECTIONS_DIALOG_DELETE_SHORTCUT = {
  keys: 'd',
  helpLabel: 'Delete connection (in dialog)',
  footerLabel: 'delete',
  bindings: [{ key: 'd', cmd: 'connections.delete' }],
} satisfies Shortcut

const CONNECTIONS_DIALOG_CLOSE_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Close connections dialog',
  footerLabel: 'close',
  bindings: [{ key: 'escape', cmd: 'connections.close' }],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_LIST_SHORTCUTS = [
  CONNECTIONS_DIALOG_NAVIGATE_SHORTCUT,
  CONNECTIONS_DIALOG_SELECT_SHORTCUT,
  CONNECTIONS_DIALOG_ADD_SHORTCUT,
  CONNECTIONS_DIALOG_EDIT_SHORTCUT,
  CONNECTIONS_DIALOG_DELETE_SHORTCUT,
  CONNECTIONS_DIALOG_CLOSE_SHORTCUT,
] as const satisfies readonly Shortcut[]

export const CONNECTIONS_DIALOG_LIST_FOOTER = toFooter(CONNECTIONS_DIALOG_LIST_SHORTCUTS)

export const CONNECTIONS_DIALOG_DELETE_CONFIRM_SHORTCUT = {
  keys: 'enter',
  helpLabel: 'Confirm delete connection',
  footerLabel: 'confirm',
  bindings: [
    { key: 'return', cmd: 'connections.delete-confirm' },
    { key: 'enter', cmd: 'connections.delete-confirm' },
  ],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_DELETE_CANCEL_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Cancel delete connection',
  footerLabel: 'cancel',
  bindings: [{ key: 'escape', cmd: 'connections.delete-cancel' }],
} satisfies Shortcut

export const CONNECTIONS_DIALOG_DELETE_FOOTER = toFooter([
  CONNECTIONS_DIALOG_DELETE_CONFIRM_SHORTCUT,
  CONNECTIONS_DIALOG_DELETE_CANCEL_SHORTCUT,
])

export const CONNECTIONS_DIALOG_EDIT_CANCEL_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Cancel edit connection (loading / error)',
  footerLabel: 'back',
  bindings: [{ key: 'escape', cmd: 'connections.edit-cancel' }],
} satisfies Shortcut

export const ADD_CONNECTION_FORM_TOGGLE_FIELD_SHORTCUT = {
  keys: 'tab',
  helpLabel: 'Toggle name / URI field',
  footerLabel: 'field',
  bindings: [
    { key: 'tab', cmd: 'connection-add.toggle-field' },
    { key: 'shift+tab', cmd: 'connection-add.toggle-field' },
  ],
} satisfies Shortcut

export const ADD_CONNECTION_FORM_ACCEPT_URI_DEFAULT_SHORTCUT = {
  keys: '→',
  helpLabel: 'Fill default local URI (empty URI field)',
  footerLabel: 'local URI',
  bindings: [{ key: 'right', cmd: 'connection-add.accept-uri-default' }],
} satisfies Shortcut

export const ADD_CONNECTION_FORM_SUBMIT_SHORTCUT = {
  keys: 'enter',
  helpLabel: 'Save connection (or advance from name to URI)',
  footerLabel: 'save',
  bindings: [
    { key: 'return', cmd: 'connection-add.submit' },
    { key: 'enter', cmd: 'connection-add.submit' },
  ],
} satisfies Shortcut

export const ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Leave inline add form fields (empty state; then Tab / 1–5 navigate)',
  footerLabel: 'leave form',
  bindings: [{ key: 'escape', cmd: 'connection-add.escape' }],
} satisfies Shortcut

const ADD_CONNECTION_FORM_ESCAPE_DIALOG_SHORTCUT = {
  keys: 'esc',
  helpLabel: 'Cancel add/edit connection (dialog)',
  footerLabel: 'back',
  bindings: [{ key: 'escape', cmd: 'connection-add.escape' }],
} satisfies Shortcut

export const INLINE_ADD_CONNECTION_FOCUSED_FOOTER = toFooter([
  ADD_CONNECTION_FORM_TOGGLE_FIELD_SHORTCUT,
  ADD_CONNECTION_FORM_ACCEPT_URI_DEFAULT_SHORTCUT,
  ADD_CONNECTION_FORM_SUBMIT_SHORTCUT,
  ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT,
])

export const CONNECTIONS_DIALOG_FORM_FOOTER = toFooter([
  ADD_CONNECTION_FORM_TOGGLE_FIELD_SHORTCUT,
  ADD_CONNECTION_FORM_ACCEPT_URI_DEFAULT_SHORTCUT,
  ADD_CONNECTION_FORM_SUBMIT_SHORTCUT,
  ADD_CONNECTION_FORM_ESCAPE_DIALOG_SHORTCUT,
])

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
  CONNECTIONS_OPEN_MANAGE_SHORTCUT,
  ...CONNECTIONS_DIALOG_LIST_SHORTCUTS.map(function toHelpOnlyShortcut(shortcut) {
    return {
      keys: shortcut.keys,
      helpLabel: shortcut.helpLabel,
      bindings: [],
    } satisfies Shortcut
  }),
  {
    keys: INLINE_ADD_CONNECTION_REFOCUS_KEY,
    helpLabel: INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT.helpLabel,
    bindings: [],
  },
  {
    keys: ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT.keys,
    helpLabel: ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT.helpLabel,
    bindings: [],
  },
]

export const CONNECTIONS_TAB_FOOTER: FooterChip[] = toFooter([CONNECTIONS_OPEN_MANAGE_SHORTCUT])
