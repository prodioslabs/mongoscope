import { registerDefaultKeys, registerEnabledFields } from '@opentui/keymap/addons'
import { createTestKeymap } from '@opentui/keymap/testing'
import { describe, expect, it } from 'vitest'
import { type AppKeymapMode } from '../../../lib/keymap-mode'
import {
  ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT,
  ADD_CONNECTION_FORM_TOGGLE_FIELD_SHORTCUT,
  DASHBOARD_SHORTCUTS,
  GLOBAL_ALWAYS_ON_SHORTCUTS,
  GLOBAL_BASE_SHORTCUTS,
  INLINE_ADD_CONNECTION_REFOCUS_KEY,
  INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT,
  toBindings,
} from '../../../shortcuts'
import {
  formEscapeEnabled,
  formFieldNavigationEnabled,
  formRefocusEnabled,
  type AddConnectionEscapeBehavior,
} from './add-connection-form-focus'

type Fired = {
  layer: string
  command: string
}

type HarnessOptions = {
  editing: boolean
  escapeBehavior: AddConnectionEscapeBehavior
  appMode?: AppKeymapMode
}

/**
 * Mirrors App always-on / base / dashboard layers + AddConnectionForm command gates.
 * Repo has no React mount harness for OpenTUI; focus is simulated via `editing`.
 */
function createInlineFormHarness(options: HarnessOptions) {
  const harness = createTestKeymap({ defaultKeys: false })
  registerDefaultKeys(harness.keymap)
  registerEnabledFields(harness.keymap)

  harness.keymap.registerLayerFields({
    appMode(value, ctx) {
      ctx.require('app.mode', value)
    },
  })
  harness.keymap.setData('app.mode', options.appMode ?? ('base' satisfies AppKeymapMode))

  const fired: Fired[] = []
  let editing = options.editing
  const notEditing = () => !editing
  const formEnabled = true
  const saving = false
  const escapeBehavior = options.escapeBehavior

  const actions = {
    blur() {
      editing = false
      fired.push({ layer: 'add-connection-form', command: 'connection-add.escape:blur' })
    },
    cancel() {
      fired.push({ layer: 'add-connection-form', command: 'connection-add.escape:cancel' })
    },
    refocus() {
      editing = true
      fired.push({ layer: 'add-connection-form', command: 'connection-add.refocus' })
    },
    setEditing(next: boolean) {
      editing = next
    },
    isEditing() {
      return editing
    },
  }

  harness.keymap.registerLayer({
    id: 'always-on',
    priority: 0,
    commands: [
      {
        name: 'app.toggle-palette',
        run() {
          fired.push({ layer: 'always-on', command: 'app.toggle-palette' })
        },
      },
      {
        name: 'app.toggle-help',
        enabled: notEditing,
        run() {
          fired.push({ layer: 'always-on', command: 'app.toggle-help' })
        },
      },
    ],
    bindings: toBindings(GLOBAL_ALWAYS_ON_SHORTCUTS),
  })

  harness.keymap.registerLayer({
    id: 'base-app',
    appMode: 'base' satisfies AppKeymapMode,
    enabled: notEditing,
    priority: 0,
    commands: [
      {
        name: 'app.quit',
        run() {
          fired.push({ layer: 'base-app', command: 'app.quit' })
        },
      },
    ],
    bindings: toBindings(GLOBAL_BASE_SHORTCUTS),
  })

  harness.keymap.registerLayer({
    id: 'dashboard-tabs',
    appMode: 'base' satisfies AppKeymapMode,
    priority: 200,
    enabled: notEditing,
    commands: [
      {
        name: 'app.select-tab',
        run({ event }: { event: { name: string } }) {
          fired.push({ layer: 'dashboard-tabs', command: `app.select-tab:${event.name}` })
        },
      },
      {
        name: 'app.cycle-tab-next',
        run() {
          fired.push({ layer: 'dashboard-tabs', command: 'app.cycle-tab-next' })
        },
      },
      {
        name: 'app.cycle-tab-prev',
        run() {
          fired.push({ layer: 'dashboard-tabs', command: 'app.cycle-tab-prev' })
        },
      },
    ],
    bindings: toBindings(DASHBOARD_SHORTCUTS),
  })

  harness.keymap.registerLayer({
    id: 'add-connection-form',
    appMode: options.appMode ?? ('base' satisfies AppKeymapMode),
    priority: 250,
    enabled: formEnabled && !saving,
    commands: [
      {
        name: 'connection-add.toggle-field',
        enabled: function toggleFieldEnabled() {
          return formFieldNavigationEnabled({
            formEnabled,
            saving,
            editing: !notEditing(),
          })
        },
        run() {
          fired.push({ layer: 'add-connection-form', command: 'connection-add.toggle-field' })
        },
      },
      {
        name: 'connection-add.escape',
        enabled: function escapeEnabled() {
          return formEscapeEnabled({
            formEnabled,
            saving,
            editing: !notEditing(),
            escapeBehavior,
          })
        },
        run() {
          if (escapeBehavior === 'cancel') {
            actions.cancel()
            return
          }
          actions.blur()
        },
      },
      {
        name: 'connection-add.refocus',
        enabled: function refocusEnabled() {
          return formRefocusEnabled({
            formEnabled,
            saving,
            editing: !notEditing(),
            escapeBehavior,
          })
        },
        run() {
          actions.refocus()
        },
      },
    ],
    bindings: toBindings([
      ADD_CONNECTION_FORM_TOGGLE_FIELD_SHORTCUT,
      ADD_CONNECTION_FORM_ESCAPE_INLINE_SHORTCUT,
      INLINE_ADD_CONNECTION_REFOCUS_SHORTCUT,
    ]),
  })

  return { harness, fired, actions }
}

describe('inline add-connection form keymap (no connection)', () => {
  it('toggles fields on Tab while focused', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('tab')
    expect(fired).toEqual([
      { layer: 'add-connection-form', command: 'connection-add.toggle-field' },
    ])
    harness.cleanup()
  })

  it('Esc blurs; then Tab and Shift+Tab reach the dashboard cycle', () => {
    const { harness, fired, actions } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('escape')
    expect(fired).toEqual([{ layer: 'add-connection-form', command: 'connection-add.escape:blur' }])
    expect(actions.isEditing()).toBe(false)

    fired.length = 0
    harness.host.press('tab')
    expect(fired).toEqual([{ layer: 'dashboard-tabs', command: 'app.cycle-tab-next' }])

    fired.length = 0
    harness.host.press('tab', { shift: true })
    expect(fired).toEqual([{ layer: 'dashboard-tabs', command: 'app.cycle-tab-prev' }])
    harness.cleanup()
  })

  it('Esc then number keys switch tabs', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('escape')
    fired.length = 0
    harness.host.press('3')
    expect(fired).toEqual([{ layer: 'dashboard-tabs', command: 'app.select-tab:3' }])
    fired.length = 0
    harness.host.press('1')
    expect(fired).toEqual([{ layer: 'dashboard-tabs', command: 'app.select-tab:1' }])
    harness.cleanup()
  })

  it('types q / 1 / 3 / ? into a focused field (no navigate or quit)', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('q')
    harness.host.press('1')
    harness.host.press('3')
    harness.host.press('?')
    expect(fired).toEqual([])
    harness.cleanup()
  })

  it('q and ? work after blur', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('escape')
    fired.length = 0
    harness.host.press('q')
    expect(fired).toEqual([{ layer: 'base-app', command: 'app.quit' }])
    fired.length = 0
    harness.host.press('?')
    expect(fired).toEqual([{ layer: 'always-on', command: 'app.toggle-help' }])
    harness.cleanup()
  })

  it('re-focus key refocuses after blur', () => {
    const { harness, fired, actions } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('escape')
    expect(actions.isEditing()).toBe(false)
    fired.length = 0
    harness.host.press(INLINE_ADD_CONNECTION_REFOCUS_KEY)
    expect(fired).toEqual([{ layer: 'add-connection-form', command: 'connection-add.refocus' }])
    expect(actions.isEditing()).toBe(true)

    fired.length = 0
    harness.host.press('tab')
    expect(fired).toEqual([
      { layer: 'add-connection-form', command: 'connection-add.toggle-field' },
    ])
    harness.cleanup()
  })

  it('does not call cancel on Esc in blur (inline) mode', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'blur',
    })
    harness.host.press('escape')
    expect(fired.some((entry) => entry.command === 'connection-add.escape:cancel')).toBe(false)
    expect(fired).toEqual([{ layer: 'add-connection-form', command: 'connection-add.escape:blur' }])
    harness.cleanup()
  })
})

describe('dialog add-connection form keymap (cancel unchanged)', () => {
  it('Esc still cancels in palette cancel mode whether or not a field is focused', () => {
    const focused = createInlineFormHarness({
      editing: true,
      escapeBehavior: 'cancel',
      appMode: 'palette',
    })
    focused.harness.host.press('escape')
    expect(focused.fired).toEqual([
      { layer: 'add-connection-form', command: 'connection-add.escape:cancel' },
    ])
    focused.harness.cleanup()

    const blurred = createInlineFormHarness({
      editing: false,
      escapeBehavior: 'cancel',
      appMode: 'palette',
    })
    blurred.harness.host.press('escape')
    expect(blurred.fired).toEqual([
      { layer: 'add-connection-form', command: 'connection-add.escape:cancel' },
    ])
    blurred.harness.cleanup()
  })

  it('does not bind re-focus while in cancel mode', () => {
    const { harness, fired } = createInlineFormHarness({
      editing: false,
      escapeBehavior: 'cancel',
      appMode: 'palette',
    })
    harness.host.press(INLINE_ADD_CONNECTION_REFOCUS_KEY)
    expect(fired).toEqual([])
    harness.cleanup()
  })
})

describe('blur lifecycle gates (pure)', () => {
  it('after blur simulation, dashboard navigation is enabled and form tab toggle is not', () => {
    expect(formFieldNavigationEnabled({ formEnabled: true, saving: false, editing: false })).toBe(
      false,
    )
    expect(
      formRefocusEnabled({
        formEnabled: true,
        saving: false,
        editing: false,
        escapeBehavior: 'blur',
      }),
    ).toBe(true)
  })
})
