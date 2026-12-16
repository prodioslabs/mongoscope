import { CliRenderEvents, InputRenderable, TextAttributes } from '@opentui/core'
import { useBindings } from '@opentui/keymap/react'
import { useRenderer } from '@opentui/react'
import { useEffect, useRef, useState } from 'react'
import { type ConnectionProfile } from '../../../../connections'
import { formatConnectionError } from '../../../../connections/format-connection-error'
import { displayText } from '../../../../lib/display-text'
import { DEFAULT_LOCAL_MONGODB_URI } from '../../../../lib/mongodb-uri'
import { type AppKeymapMode } from '../../../lib/keymap-mode'
import { whenNotEditing } from '../../../lib/when-not-editing'
import { useAddConnection, useUpdateConnection } from '../../../queries/connection'
import { useFooter, type FooterKeybinding } from '../../../stores/footer'
import { useSession } from '../../../stores/session'
import { useTheme } from '../../../stores/theme'
import { useFooterKeybindings } from '../../footer-keybindings'
import {
  formEscapeEnabled,
  formFieldNavigationEnabled,
  formRefocusEnabled,
  INLINE_ADD_CONNECTION_REFOCUS_KEY,
  type AddConnectionEscapeBehavior,
} from './add-connection-form-focus'

const FOCUSED_FOOTER_KEYBINDINGS: FooterKeybinding[] = [
  { keys: 'tab', label: 'field' },
  { keys: '→', label: 'local URI' },
  { keys: 'enter', label: 'save' },
  { keys: 'esc', label: 'leave form' },
]

const BLURRED_FOOTER_KEYBINDINGS: FooterKeybinding[] = [
  { keys: INLINE_ADD_CONNECTION_REFOCUS_KEY, label: 'add' },
]

const EMPTY_FOOTER_KEYBINDINGS: FooterKeybinding[] = []

/** Replaces dashboard `tab cycle` while a field is focused (same pattern as dialogs). */
const FOCUSED_FORM_FOOTER_OVERLAY_ID = 'inline-add-connection-form'

type FocusField = 'name' | 'uri'

type ConnectionFormMode = 'add' | 'edit'

type AddConnectionFormProps = {
  appMode: AppKeymapMode
  enabled?: boolean
  /** When false, do not steal focus on mount (keeps dashboard 1–5 usable). */
  autoFocus?: boolean
  showFooterKeybindings?: boolean
  /**
   * `cancel` (default): Esc runs `onCancel` (connections dialog).
   * `blur`: Esc only blurs the focused field (inline empty-state; `onCancel` unused).
   */
  escapeBehavior?: AddConnectionEscapeBehavior
  mode?: ConnectionFormMode
  /** Required when mode is `edit`. */
  editConnectionId?: string
  initialName?: string
  initialUri?: string
  onSuccess: (profile: ConnectionProfile) => void
  onCancel: () => void
}

export function AddConnectionForm({
  appMode,
  enabled = true,
  autoFocus = true,
  showFooterKeybindings = false,
  escapeBehavior = 'cancel',
  mode = 'add',
  editConnectionId,
  initialName = '',
  initialUri = '',
  onSuccess,
  onCancel,
}: AddConnectionFormProps) {
  const renderer = useRenderer()
  const theme = useTheme((s) => s.theme)
  const activeTab = useSession((s) => s.activeTab)
  const pushOverlayKeybindings = useFooter((s) => s.pushOverlayKeybindings)
  const popOverlayKeybindings = useFooter((s) => s.popOverlayKeybindings)
  const addConnection = useAddConnection()
  const updateConnection = useUpdateConnection()
  const isEdit = mode === 'edit'
  const saving = isEdit ? updateConnection.isPending : addConnection.isPending
  const notEditing = whenNotEditing(renderer)

  const [name, setName] = useState(initialName)
  const [uri, setUri] = useState(initialUri)
  const [focusField, setFocusField] = useState<FocusField>(isEdit ? 'uri' : 'name')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [fieldsFocused, setFieldsFocused] = useState(false)

  const nameInputRef = useRef<InputRenderable | null>(null)
  const uriInputRef = useRef<InputRenderable | null>(null)
  const nameRef = useRef(name)
  const uriRef = useRef(uri)
  const focusFieldRef = useRef(focusField)
  const onSuccessRef = useRef(onSuccess)
  const onCancelRef = useRef(onCancel)
  const editConnectionIdRef = useRef(editConnectionId)
  const escapeBehaviorRef = useRef(escapeBehavior)

  nameRef.current = name
  uriRef.current = uri
  focusFieldRef.current = focusField
  onSuccessRef.current = onSuccess
  onCancelRef.current = onCancel
  editConnectionIdRef.current = editConnectionId
  escapeBehaviorRef.current = escapeBehavior

  // Blurred: contribute `a add` beside dashboard tab chips. Focused: overlay replaces them.
  useFooterKeybindings(
    showFooterKeybindings && !fieldsFocused ? BLURRED_FOOTER_KEYBINDINGS : EMPTY_FOOTER_KEYBINDINGS,
  )

  useEffect(
    function syncFocusedFormFooterOverlay() {
      if (!showFooterKeybindings || !fieldsFocused) {
        return
      }
      pushOverlayKeybindings(FOCUSED_FORM_FOOTER_OVERLAY_ID, FOCUSED_FOOTER_KEYBINDINGS)
      return function clearFocusedFormFooterOverlay() {
        popOverlayKeybindings(FOCUSED_FORM_FOOTER_OVERLAY_ID)
      }
    },
    [fieldsFocused, popOverlayKeybindings, pushOverlayKeybindings, showFooterKeybindings],
  )

  useEffect(
    function syncInitialValuesWhenEditing() {
      setName(initialName)
      setUri(initialUri)
      setValidationError(null)
      setFocusField(isEdit ? 'uri' : 'name')
    },
    [initialName, initialUri, isEdit, editConnectionId],
  )

  function blurFormFields() {
    const nameInput = nameInputRef.current
    if (nameInput != null && !nameInput.isDestroyed && nameInput.focused) {
      nameInput.blur()
    }
    const uriInput = uriInputRef.current
    if (uriInput != null && !uriInput.isDestroyed && uriInput.focused) {
      uriInput.blur()
    }
  }

  function focusFieldInput(field: FocusField) {
    const input = field === 'name' ? nameInputRef.current : uriInputRef.current
    if (input == null || input.isDestroyed) {
      return
    }
    input.focus()
  }

  useEffect(
    function syncFieldsFocusedFromRenderer() {
      function onFocusedEditor(current: object | null) {
        const nameInput = nameInputRef.current
        const uriInput = uriInputRef.current
        const ours = current != null && (current === nameInput || current === uriInput)
        setFieldsFocused(ours)
      }

      onFocusedEditor(renderer.currentFocusedEditor)
      renderer.on(CliRenderEvents.FOCUSED_EDITOR, onFocusedEditor)
      return function unsubscribeFocusedEditor() {
        renderer.off(CliRenderEvents.FOCUSED_EDITOR, onFocusedEditor)
      }
    },
    [renderer],
  )

  useEffect(
    function focusActiveFieldInput() {
      if (!enabled || !autoFocus) {
        return
      }
      const timer = setTimeout(function focusInput() {
        focusFieldInput(focusField)
      }, 1)
      return function clearFocusTimer() {
        clearTimeout(timer)
      }
    },
    [autoFocus, enabled, focusField],
  )

  useEffect(
    function blurFormFieldsOnUnmountOrTabChange() {
      return function blurFormFieldsOnCleanup() {
        blurFormFields()
      }
    },
    // Tab change unmounts most hosts; keep activeTab so a surviving host still blurs.
    [activeTab],
  )

  function saveConnection() {
    if (saving) {
      return
    }

    const nextName = nameRef.current.trim()
    const nextUri = uriRef.current.trim()
    if (nextName === '' || nextUri === '') {
      setValidationError('Name and URI are required')
      return
    }

    setValidationError(null)

    if (isEdit) {
      const id = editConnectionIdRef.current
      if (id == null || id.trim() === '') {
        setValidationError('Connection id missing')
        return
      }
      updateConnection.reset()
      updateConnection.mutate(
        { id, name: nextName, uri: nextUri },
        {
          onSuccess(profile) {
            blurFormFields()
            onSuccessRef.current(profile)
          },
        },
      )
      return
    }

    addConnection.reset()
    addConnection.mutate(
      { name: nextName, uri: nextUri },
      {
        onSuccess(profile) {
          blurFormFields()
          onSuccessRef.current(profile)
        },
      },
    )
  }

  const saveConnectionRef = useRef(saveConnection)
  saveConnectionRef.current = saveConnection

  const mutationError = isEdit
    ? updateConnection.isError && updateConnection.error != null
      ? formatConnectionError(updateConnection.error)
      : null
    : addConnection.isError && addConnection.error != null
      ? formatConnectionError(addConnection.error)
      : null
  const error = validationError ?? mutationError

  useBindings(
    function createAddConnectionFormLayer() {
      const canAcceptDefaultUri = focusField === 'uri' && uri === ''

      return {
        appMode,
        // Above dashboard Tab-cycle (200) so Name↔URI wins while focused.
        priority: 250,
        enabled: enabled && !saving,
        commands: [
          {
            name: 'connection-add.accept-uri-default',
            enabled: function acceptUriDefaultEnabled() {
              return formFieldNavigationEnabled({
                formEnabled: enabled,
                saving,
                editing: !notEditing(),
              })
            },
            run() {
              if (focusFieldRef.current !== 'uri' || uriRef.current !== '') {
                return false
              }
              setUri(DEFAULT_LOCAL_MONGODB_URI)
            },
          },
          {
            name: 'connection-add.submit',
            enabled: function submitEnabled() {
              return formFieldNavigationEnabled({
                formEnabled: enabled,
                saving,
                editing: !notEditing(),
              })
            },
            run() {
              if (focusFieldRef.current === 'name') {
                setFocusField('uri')
                focusFieldInput('uri')
              } else {
                saveConnectionRef.current()
              }
            },
          },
          {
            name: 'connection-add.toggle-field',
            enabled: function toggleFieldEnabled() {
              return formFieldNavigationEnabled({
                formEnabled: enabled,
                saving,
                editing: !notEditing(),
              })
            },
            run() {
              const nextField = focusFieldRef.current === 'name' ? 'uri' : 'name'
              setFocusField(nextField)
              focusFieldInput(nextField)
            },
          },
          {
            name: 'connection-add.escape',
            enabled: function escapeEnabled() {
              return formEscapeEnabled({
                formEnabled: enabled,
                saving,
                editing: !notEditing(),
                escapeBehavior: escapeBehaviorRef.current,
              })
            },
            run() {
              if (escapeBehaviorRef.current === 'cancel') {
                onCancelRef.current()
                return
              }
              blurFormFields()
            },
          },
          {
            name: 'connection-add.refocus',
            enabled: function refocusEnabled() {
              return formRefocusEnabled({
                formEnabled: enabled,
                saving,
                editing: !notEditing(),
                escapeBehavior: escapeBehaviorRef.current,
              })
            },
            run() {
              focusFieldInput(focusFieldRef.current)
            },
          },
        ],
        bindings: [
          ...(canAcceptDefaultUri
            ? [{ key: 'right' as const, cmd: 'connection-add.accept-uri-default' as const }]
            : []),
          { key: 'return', cmd: 'connection-add.submit' },
          { key: 'enter', cmd: 'connection-add.submit' },
          { key: 'tab', cmd: 'connection-add.toggle-field' },
          { key: 'shift+tab', cmd: 'connection-add.toggle-field' },
          { key: 'escape', cmd: 'connection-add.escape' },
          {
            key: INLINE_ADD_CONNECTION_REFOCUS_KEY,
            cmd: 'connection-add.refocus',
          },
        ],
      }
    },
    [appMode, enabled, escapeBehavior, focusField, notEditing, renderer, saving, uri],
  )

  return (
    <box flexDirection="column" gap={1}>
      <text
        content={isEdit ? 'Edit connection' : 'Add connection'}
        fg={theme.text}
        attributes={TextAttributes.BOLD}
      />
      <text
        content="Stores connection details (including URI) in the OS keychain."
        fg={theme.textMuted}
      />

      <box flexDirection="column" gap={0}>
        <text content="Name" fg={focusField === 'name' ? theme.accent : theme.textMuted} />
        <input
          ref={nameInputRef}
          value={name}
          onInput={setName}
          onSubmit={() => {
            setFocusField('uri')
            focusFieldInput('uri')
          }}
          focusedBackgroundColor={theme.backgroundElement}
          backgroundColor={theme.backgroundElement}
          cursorColor={theme.primary}
          focusedTextColor={theme.text}
          textColor={theme.text}
          placeholder="e.g. local"
          placeholderColor={theme.textMuted}
        />
      </box>

      <box flexDirection="column" gap={0}>
        <text content="URI" fg={focusField === 'uri' ? theme.accent : theme.textMuted} />
        <input
          ref={uriInputRef}
          value={uri}
          onInput={setUri}
          onSubmit={() => {
            saveConnection()
          }}
          focusedBackgroundColor={theme.backgroundElement}
          backgroundColor={theme.backgroundElement}
          cursorColor={theme.primary}
          focusedTextColor={theme.text}
          textColor={theme.text}
          placeholder={DEFAULT_LOCAL_MONGODB_URI}
          placeholderColor={theme.textMuted}
        />
      </box>

      {error ? <text content={displayText(error)} fg={theme.error} /> : null}
      {saving ? <text content="Saving…" fg={theme.textMuted} /> : null}
    </box>
  )
}
