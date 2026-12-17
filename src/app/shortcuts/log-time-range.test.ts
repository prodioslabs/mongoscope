import { describe, expect, it } from 'vitest'
import { LOGS_SHORTCUTS } from './logs'
import {
  LOG_TIME_RANGE_CLEAR_SHORTCUT,
  LOG_TIME_RANGE_DIALOG_FOOTER,
  LOG_TIME_RANGE_DIALOG_HINT,
  LOG_TIME_RANGE_DIALOG_SHORTCUTS,
  LOG_TIME_RANGE_OPEN_SHORTCUT,
} from './log-time-range'
import { SLOW_QUERIES_SHORTCUTS, toBindings } from './index'

describe('log time range shortcuts', () => {
  it('binds b to open on Slow Queries and Logs', () => {
    expect(LOG_TIME_RANGE_OPEN_SHORTCUT.keys).toBe('b')
    expect(LOG_TIME_RANGE_OPEN_SHORTCUT.bindings).toEqual([
      { key: 'b', cmd: 'log-time-range.open' },
    ])

    const sq = SLOW_QUERIES_SHORTCUTS.find((s) =>
      s.bindings.some((b) => b.cmd === 'log-time-range.open'),
    )
    expect(sq?.keys).toBe('b')

    const logs = LOGS_SHORTCUTS.find((s) => s.bindings.some((b) => b.cmd === 'log-time-range.open'))
    expect(logs?.keys).toBe('b')
  })

  it('dialog footer uses tab/arrows not letter toggles for anchor/zone', () => {
    const keys = LOG_TIME_RANGE_DIALOG_FOOTER.map((chip) => chip.keys)
    expect(keys).toContain('tab')
    expect(keys).toContain('←→')
    expect(keys).toContain('enter')
    expect(keys).toContain('esc')
    expect(keys).toContain('x')
    // No letter chips for anchor/zone toggles (would steal typed input). Clear `x` is ok (whenNotEditing).
    expect(keys).not.toContain('a')
    expect(keys).not.toContain('n')
    expect(keys).not.toContain('l')
    expect(keys).not.toContain('z')
  })

  it('dialog bindings and hint derive from shortcut module', () => {
    const bindings = toBindings(LOG_TIME_RANGE_DIALOG_SHORTCUTS)
    expect(bindings).toContainEqual({ key: 'tab', cmd: 'log-time-range.row-next' })
    expect(bindings).toContainEqual({ key: 'x', cmd: 'log-time-range.clear' })
    expect(bindings).toContainEqual({ key: 'enter', cmd: 'log-time-range.apply' })
    expect(bindings).toContainEqual({ key: 'escape', cmd: 'log-time-range.cancel' })
    expect(LOG_TIME_RANGE_DIALOG_HINT).toBe(
      'tab rows · ←→ change · enter apply · x clear · esc cancel',
    )
  })

  it('help text does not claim Grafana parity', () => {
    expect(LOG_TIME_RANGE_OPEN_SHORTCUT.helpLabel.toLowerCase()).not.toContain('same as grafana')
    expect(LOG_TIME_RANGE_OPEN_SHORTCUT.helpLabel.toLowerCase()).not.toContain('matches grafana')
  })

  it('Logs clear binding uses x without conflicting with category pills', () => {
    expect(LOG_TIME_RANGE_CLEAR_SHORTCUT.bindings).toEqual([
      { key: 'x', cmd: 'log-time-range.clear' },
    ])
    const categoryKeys = new Set(
      LOGS_SHORTCUTS.find((s) => s.keys === 'c/w/r/n/s')?.bindings.map((b) => b.key) ?? [],
    )
    expect(categoryKeys.has('x')).toBe(false)
  })

  it('toBindings includes open command for Slow Queries static filter', () => {
    const bindings = toBindings(
      SLOW_QUERIES_SHORTCUTS.filter((shortcut) =>
        shortcut.bindings.some((b) => b.cmd === 'log-time-range.open'),
      ),
    )
    expect(bindings).toEqual([{ key: 'b', cmd: 'log-time-range.open' }])
  })
})
