import { registerDefaultKeys, registerEnabledFields } from '@opentui/keymap/addons'
import { createTestKeymap } from '@opentui/keymap/testing'
import { describe, expect, it } from 'vitest'
import { type AppKeymapMode } from '../lib/keymap-mode'
import { GLOBAL_BASE_SHORTCUTS, SLOW_QUERIES_SHORTCUTS, toBindings } from './index'

type FiredCommand = {
  name: string
}

function createOpenTailHarness(options: {
  appMode: AppKeymapMode
  slowQueriesEnabled: () => boolean
  globalEnabled: () => boolean
}) {
  const harness = createTestKeymap({ defaultKeys: false })
  registerDefaultKeys(harness.keymap)
  registerEnabledFields(harness.keymap)

  harness.keymap.registerLayerFields({
    appMode(value, ctx) {
      ctx.require('app.mode', value)
    },
  })
  harness.keymap.setData('app.mode', options.appMode)

  const fired: FiredCommand[] = []

  harness.keymap.registerLayer({
    appMode: 'base' satisfies AppKeymapMode,
    enabled: options.slowQueriesEnabled,
    priority: 10,
    commands: [
      {
        name: 'slow-queries.open-tail',
        run() {
          fired.push({ name: 'slow-queries.open-tail' })
        },
      },
    ],
    bindings: toBindings(
      SLOW_QUERIES_SHORTCUTS.filter((shortcut) =>
        shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.open-tail'),
      ),
    ),
  })

  harness.keymap.registerLayer({
    appMode: 'base' satisfies AppKeymapMode,
    enabled: options.globalEnabled,
    priority: 0,
    commands: [
      {
        name: 'app.cycle-theme',
        run() {
          fired.push({ name: 'app.cycle-theme' })
        },
      },
    ],
    bindings: toBindings(
      GLOBAL_BASE_SHORTCUTS.filter((shortcut) =>
        shortcut.bindings.some((binding) => binding.cmd === 'app.cycle-theme'),
      ),
    ),
  })

  return { harness, fired }
}

describe('slow-queries.open-tail keymap', () => {
  it('binds only plain s (no shift+t) in the Slow Queries registry', () => {
    const openTail = SLOW_QUERIES_SHORTCUTS.find((shortcut) =>
      shortcut.bindings.some((binding) => binding.cmd === 'slow-queries.open-tail'),
    )
    expect(openTail?.keys).toBe('s')
    expect(openTail?.bindings).toEqual([{ key: 's', cmd: 'slow-queries.open-tail' }])
    expect(openTail?.bindings.some((binding) => binding.key === 'shift+t')).toBe(false)
  })

  it('opens the dialog on s in static mode (base + enabled)', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'base',
      slowQueriesEnabled: () => true,
      globalEnabled: () => true,
    })
    harness.host.press('s')
    expect(fired).toEqual([{ name: 'slow-queries.open-tail' }])
    harness.cleanup()
  })

  it('opens the dialog on s in live mode (same base layer gate)', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'base',
      slowQueriesEnabled: () => true,
      globalEnabled: () => true,
    })
    harness.host.press('s')
    expect(fired.map((entry) => entry.name)).toEqual(['slow-queries.open-tail'])
    expect(fired.some((entry) => entry.name === 'app.cycle-theme')).toBe(false)
    harness.cleanup()
  })

  it('does nothing for a parsed shift+t event', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'base',
      slowQueriesEnabled: () => true,
      globalEnabled: () => true,
    })
    harness.host.press('t', { shift: true })
    expect(fired).toEqual([])
    harness.cleanup()
  })

  it('still cycles the theme on plain t', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'base',
      slowQueriesEnabled: () => true,
      globalEnabled: () => true,
    })
    harness.host.press('t')
    expect(fired).toEqual([{ name: 'app.cycle-theme' }])
    harness.cleanup()
  })

  it('does nothing on s while a dialog is open (palette mode)', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'palette',
      slowQueriesEnabled: () => true,
      globalEnabled: () => true,
    })
    harness.host.press('s')
    expect(fired).toEqual([])
    harness.cleanup()
  })

  it('does nothing on s while a text input is focused (whenNotEditing false)', () => {
    const { harness, fired } = createOpenTailHarness({
      appMode: 'base',
      slowQueriesEnabled: () => false,
      globalEnabled: () => false,
    })
    harness.host.press('s')
    harness.host.press('t')
    expect(fired).toEqual([])
    harness.cleanup()
  })
})
