/**
 * Focus gates for the add-connection form keymap + footer.
 * Pure so keymap harness tests can assert without mounting OpenTUI.
 */

export type AddConnectionEscapeBehavior = 'blur' | 'cancel'

/** Same notion as `whenNotEditing`: an editor currently owns focus. */
export function isEditingFocused(focusedEditor: object | null): boolean {
  return focusedEditor != null
}

export function formFieldNavigationEnabled(options: {
  formEnabled: boolean
  saving: boolean
  editing: boolean
}): boolean {
  return options.formEnabled && !options.saving && options.editing
}

export function formEscapeEnabled(options: {
  formEnabled: boolean
  saving: boolean
  editing: boolean
  escapeBehavior: AddConnectionEscapeBehavior
}): boolean {
  if (!options.formEnabled || options.saving) {
    return false
  }
  if (options.escapeBehavior === 'cancel') {
    return true
  }
  return options.editing
}

export function formRefocusEnabled(options: {
  formEnabled: boolean
  saving: boolean
  editing: boolean
  escapeBehavior: AddConnectionEscapeBehavior
}): boolean {
  return (
    options.formEnabled && !options.saving && options.escapeBehavior === 'blur' && !options.editing
  )
}

/** Inline empty-state re-focus — free on live tabs while the gate hides dashboards. */
export const INLINE_ADD_CONNECTION_REFOCUS_KEY = 'a' as const
