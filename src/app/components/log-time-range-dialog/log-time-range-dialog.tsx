import { InputRenderable, TextAttributes } from '@opentui/core'
import { useBindings } from '@opentui/keymap/react'
import { useRenderer } from '@opentui/react'
import { useEffect, useRef, useState } from 'react'
import {
  TIME_RANGE_BOUNDARY_RULE,
  TIME_RANGE_PRESETS,
  formatDateTimeInZone,
  formatNoLinesInRangeMessage,
  formatResolvedPreview,
  parseTimeBoundInput,
  probeLogFileCoverage,
  rangeIsEntirelyAfterFile,
  resolveBound,
  resolvePreset,
  resolveTimeRangeInput,
  type AppliedLogTimeRange,
  type LogFileCoverage,
  type TimeRangeAnchor,
  type TimeRangePresetId,
  type TimeZoneMode,
} from '../../../log-time-range'
import { displayText } from '../../../lib/display-text'
import { type AppKeymapMode } from '../../lib/keymap-mode'
import { whenNotEditing } from '../../lib/when-not-editing'
import { LOG_TIME_RANGE_DIALOG_FOOTER } from '../../shortcuts/log-time-range'
import { useFooter } from '../../stores/footer'
import { useTheme } from '../../stores/theme'
import { Dialog } from '../ui/dialog'

type DialogRow = 'from' | 'to' | 'presets' | 'anchor' | 'zone'

const ROWS: readonly DialogRow[] = ['from', 'to', 'presets', 'anchor', 'zone']

const ANCHORS: readonly TimeRangeAnchor[] = ['log-end', 'now']
const ZONES: readonly TimeZoneMode[] = ['local', 'utc']

/** Shown in empty-range hint; left/right on the Anchor row select log-end. */
export const LOG_TIME_RANGE_ANCHOR_HINT_KEY = '←/→'

type LogTimeRangeDialogProps = {
  open: boolean
  /**
   * Readable path for coverage probe (elevated temp when the original log is
   * root-owned; otherwise the session log path).
   */
  logPath: string | null
  currentRange: AppliedLogTimeRange | null
  isPending: boolean
  onApply: (range: AppliedLogTimeRange | null) => void
  onCancel: () => void
}

export function LogTimeRangeDialog({
  open,
  logPath,
  currentRange,
  isPending,
  onApply,
  onCancel,
}: LogTimeRangeDialogProps) {
  const renderer = useRenderer()
  const theme = useTheme((s) => s.theme)
  const pushOverlayKeybindings = useFooter((s) => s.pushOverlayKeybindings)
  const popOverlayKeybindings = useFooter((s) => s.popOverlayKeybindings)
  const notEditing = whenNotEditing(renderer)

  const [fromText, setFromText] = useState('')
  const [toText, setToText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [coverage, setCoverage] = useState<LogFileCoverage | null>(null)
  const [coverageError, setCoverageError] = useState<string | null>(null)
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0)
  const [anchor, setAnchor] = useState<TimeRangeAnchor>('log-end')
  const [zone, setZone] = useState<TimeZoneMode>('local')
  const [focusRow, setFocusRow] = useState<DialogRow>('presets')
  const [preview, setPreview] = useState<ReturnType<typeof formatResolvedPreview> | null>(null)

  const fromRef = useRef<InputRenderable | null>(null)
  const toRef = useRef<InputRenderable | null>(null)
  const fromTextRef = useRef(fromText)
  const toTextRef = useRef(toText)
  const coverageRef = useRef(coverage)
  const selectedPresetIndexRef = useRef(selectedPresetIndex)
  const focusRowRef = useRef(focusRow)
  const anchorRef = useRef(anchor)
  const zoneRef = useRef(zone)
  const onApplyRef = useRef(onApply)
  const onCancelRef = useRef(onCancel)

  fromTextRef.current = fromText
  toTextRef.current = toText
  coverageRef.current = coverage
  selectedPresetIndexRef.current = selectedPresetIndex
  focusRowRef.current = focusRow
  anchorRef.current = anchor
  zoneRef.current = zone
  onApplyRef.current = onApply
  onCancelRef.current = onCancel

  useEffect(
    function resetDialogWhenOpened() {
      if (!open) {
        return
      }
      if (currentRange != null) {
        setFromText(currentRange.fromExpression)
        setToText(currentRange.toExpression)
        setAnchor(currentRange.anchor)
        setZone(currentRange.zone)
      } else {
        setFromText('')
        setToText('')
        setAnchor('log-end')
        setZone('local')
      }
      setError(null)
      setPreview(null)
      setSelectedPresetIndex(0)
      setFocusRow('presets')
    },
    [currentRange, open],
  )

  useEffect(
    function loadCoverageWhenOpened() {
      if (!open || logPath == null) {
        setCoverage(null)
        setCoverageError(null)
        return
      }
      let cancelled = false
      void probeLogFileCoverage(logPath)
        .then(function onCoverage(result) {
          if (cancelled) {
            return
          }
          setCoverage(result)
          setCoverageError(result == null ? 'could not read first/last timestamps' : null)
        })
        .catch(function onCoverageFail(err: unknown) {
          if (cancelled) {
            return
          }
          setCoverage(null)
          const message = err instanceof Error ? err.message : 'could not read coverage'
          setCoverageError(
            /eacces|permission denied/i.test(message)
              ? 'Permission denied reading the log — reopen from Welcome and retry with sudo'
              : message,
          )
        })
      return function cancelCoverage() {
        cancelled = true
      }
    },
    [logPath, open],
  )

  useEffect(
    function syncTimeRangeDialogFooter() {
      if (!open) {
        return
      }
      pushOverlayKeybindings('log-time-range-dialog', LOG_TIME_RANGE_DIALOG_FOOTER)
      return function clearTimeRangeDialogFooter() {
        popOverlayKeybindings('log-time-range-dialog')
      }
    },
    [open, popOverlayKeybindings, pushOverlayKeybindings],
  )

  useEffect(
    function refreshPreview() {
      if (!open) {
        return
      }
      const cov = coverage
      if (cov == null) {
        setPreview(null)
        return
      }
      const resolved = resolveTimeRangeInput({
        fromText,
        toText,
        zone,
        anchor,
        nowMs: Date.now(),
        endMs: cov.lastTimestampMs,
        coverage: cov,
      })
      if (!resolved.ok || resolved.range == null) {
        setPreview(null)
        return
      }
      setPreview(formatResolvedPreview(resolved.range))
    },
    [anchor, coverage, fromText, open, toText, zone],
  )

  useBindings(
    function createTimeRangeDialogLayer() {
      function focusRowIndex(row: DialogRow) {
        setFocusRow(row)
        if (row === 'from') {
          fromRef.current?.focus()
        } else if (row === 'to') {
          toRef.current?.focus()
        } else {
          const focused = renderer.currentFocusedEditor
          if (focused != null && typeof focused.blur === 'function') {
            focused.blur()
          }
        }
      }

      function moveRow(delta: number) {
        const index = ROWS.indexOf(focusRowRef.current)
        const next = ROWS[(index + delta + ROWS.length) % ROWS.length]!
        focusRowIndex(next)
      }

      function cycleSelection(delta: number) {
        const row = focusRowRef.current
        if (row === 'presets') {
          setSelectedPresetIndex((prev) => {
            const len = TIME_RANGE_PRESETS.length
            return (prev + delta + len) % len
          })
          return
        }
        if (row === 'anchor') {
          setAnchor((prev) => {
            const index = ANCHORS.indexOf(prev)
            return ANCHORS[(index + delta + ANCHORS.length) % ANCHORS.length]!
          })
          return
        }
        if (row === 'zone') {
          setZone((prev) => {
            const index = ZONES.indexOf(prev)
            return ZONES[(index + delta + ZONES.length) % ZONES.length]!
          })
        }
      }

      function applyResolved(): boolean {
        const cov = coverageRef.current
        if (cov == null) {
          setError(coverageError ?? 'could not read log file coverage')
          return false
        }
        const nowMs = Date.now()
        const endMs = cov.lastTimestampMs
        const resolved = resolveTimeRangeInput({
          fromText: fromTextRef.current,
          toText: toTextRef.current,
          zone: zoneRef.current,
          anchor: anchorRef.current,
          nowMs,
          endMs,
          coverage: cov,
        })
        if (!resolved.ok) {
          if (resolved.error.includes('outside')) {
            setError(
              outsideCoverageMessage({
                coverage: cov,
                zone: zoneRef.current,
                nowMs,
                endMs,
                fromText: fromTextRef.current,
                toText: toTextRef.current,
                anchor: anchorRef.current,
              }),
            )
            return false
          }
          setError(resolved.error)
          return false
        }
        setError(null)
        onApplyRef.current(resolved.range)
        return true
      }

      function applyPreset(id: TimeRangePresetId): boolean {
        if (id === 'all') {
          setError(null)
          onApplyRef.current(null)
          return true
        }
        const cov = coverageRef.current
        if (cov == null) {
          setError(coverageError ?? 'could not read log file coverage')
          return false
        }
        const nowMs = Date.now()
        const endMs = cov.lastTimestampMs
        const preset = resolvePreset(id, anchorRef.current, nowMs, endMs)
        if (preset == null) {
          setError('could not resolve preset')
          return false
        }
        setFromText(preset.fromExpression)
        setToText(preset.toExpression)
        const resolved = resolveTimeRangeInput({
          fromText: preset.fromExpression,
          toText: preset.toExpression,
          zone: zoneRef.current,
          anchor: anchorRef.current,
          nowMs,
          endMs,
          coverage: cov,
        })
        if (!resolved.ok) {
          if (resolved.error.includes('outside')) {
            setError(
              outsideCoverageMessage({
                coverage: cov,
                zone: zoneRef.current,
                nowMs,
                endMs,
                fromText: preset.fromExpression,
                toText: preset.toExpression,
                anchor: anchorRef.current,
              }),
            )
            return false
          }
          setError(resolved.error)
          return false
        }
        setError(null)
        onApplyRef.current(resolved.range)
        return true
      }

      return {
        appMode: 'palette' satisfies AppKeymapMode,
        enabled: function timeRangeDialogBindingsEnabled() {
          return open && !isPending && notEditing()
        },
        priority: 50,
        commands: [
          {
            name: 'log-time-range.row-prev',
            run() {
              moveRow(-1)
            },
          },
          {
            name: 'log-time-range.row-next',
            run() {
              moveRow(1)
            },
          },
          {
            name: 'log-time-range.sel-prev',
            run() {
              cycleSelection(-1)
            },
          },
          {
            name: 'log-time-range.sel-next',
            run() {
              cycleSelection(1)
            },
          },
          {
            name: 'log-time-range.clear',
            run() {
              applyPreset('all')
            },
          },
          {
            name: 'log-time-range.apply',
            run() {
              if (isPending) {
                return
              }
              if (focusRowRef.current === 'presets') {
                const preset = TIME_RANGE_PRESETS[selectedPresetIndexRef.current]
                if (preset != null) {
                  applyPreset(preset.id)
                }
                return
              }
              applyResolved()
            },
          },
          {
            name: 'log-time-range.cancel',
            run() {
              onCancelRef.current()
            },
          },
        ],
        bindings: [
          { key: 'shift+tab', cmd: 'log-time-range.row-prev' },
          { key: 'tab', cmd: 'log-time-range.row-next' },
          { key: 'up', cmd: 'log-time-range.row-prev' },
          { key: 'down', cmd: 'log-time-range.row-next' },
          { key: 'left', cmd: 'log-time-range.sel-prev' },
          { key: 'right', cmd: 'log-time-range.sel-next' },
          { key: 'x', cmd: 'log-time-range.clear' },
          { key: 'return', cmd: 'log-time-range.apply' },
          { key: 'enter', cmd: 'log-time-range.apply' },
          { key: 'escape', cmd: 'log-time-range.cancel' },
        ],
      }
    },
    [coverageError, isPending, notEditing, open, renderer],
  )

  useBindings(
    function createTimeRangeDialogEditingLayer() {
      return {
        appMode: 'palette' satisfies AppKeymapMode,
        enabled: function timeRangeEditingBindingsEnabled() {
          return open && !isPending && !notEditing()
        },
        priority: 55,
        commands: [
          {
            name: 'log-time-range.blur',
            run() {
              const focused = renderer.currentFocusedEditor
              if (focused != null && typeof focused.blur === 'function') {
                focused.blur()
              }
              setError(null)
            },
          },
          {
            name: 'log-time-range.submit-while-editing',
            run() {
              const cov = coverageRef.current
              if (cov == null) {
                setError(coverageError ?? 'could not read log file coverage')
                return
              }
              const resolved = resolveTimeRangeInput({
                fromText: fromTextRef.current,
                toText: toTextRef.current,
                zone: zoneRef.current,
                anchor: anchorRef.current,
                nowMs: Date.now(),
                endMs: cov.lastTimestampMs,
                coverage: cov,
              })
              if (!resolved.ok) {
                if (resolved.error.includes('outside')) {
                  setError(
                    outsideCoverageMessage({
                      coverage: cov,
                      zone: zoneRef.current,
                      nowMs: Date.now(),
                      endMs: cov.lastTimestampMs,
                      fromText: fromTextRef.current,
                      toText: toTextRef.current,
                      anchor: anchorRef.current,
                    }),
                  )
                  return
                }
                setError(resolved.error)
                return
              }
              setError(null)
              onApplyRef.current(resolved.range)
            },
          },
        ],
        bindings: [
          { key: 'escape', cmd: 'log-time-range.blur' },
          { key: 'tab', cmd: 'log-time-range.blur' },
          { key: 'return', cmd: 'log-time-range.submit-while-editing' },
          { key: 'enter', cmd: 'log-time-range.submit-while-editing' },
        ],
      }
    },
    [coverageError, isPending, notEditing, open, renderer],
  )

  if (!open) {
    return null
  }

  const endLabel = coverage != null ? formatDateTimeInZone(coverage.lastTimestampMs, zone) : '…'
  const anchorLabel = anchor === 'log-end' ? `log end (${endLabel})` : 'now'

  return (
    <Dialog open onClose={onCancel} width={68}>
      <box paddingLeft={2} paddingRight={2} paddingBottom={1} gap={1}>
        <text content="Time range" fg={theme.text} attributes={TextAttributes.BOLD} />
        <text
          content={displayText(
            'Expression style familiar from Grafana (now-/end-). Absolute or relative; resolves once when applied.',
          )}
          fg={theme.textMuted}
        />
        <text content={displayText(TIME_RANGE_BOUNDARY_RULE)} fg={theme.textMuted} />

        {coverage != null ? (
          <text
            content={displayText(
              `file: ${formatDateTimeInZone(coverage.firstTimestampMs, zone)} → ${formatDateTimeInZone(coverage.lastTimestampMs, zone)} (${zone})`,
            )}
            fg={theme.textMuted}
          />
        ) : (
          <text
            content={displayText(coverageError ?? 'reading file coverage…')}
            fg={theme.textMuted}
          />
        )}

        <box flexDirection="row" gap={1} alignItems="center">
          <text
            content={displayText(`${focusRow === 'from' ? '●' : '○'} From:`)}
            fg={focusRow === 'from' ? theme.primary : theme.text}
          />
          <input
            ref={fromRef}
            width={28}
            value={fromText}
            placeholder="now-15m / end-1h / date"
            backgroundColor={theme.backgroundElement}
            focusedBackgroundColor={theme.backgroundElement}
            textColor={theme.text}
            focusedTextColor={theme.text}
            cursorColor={theme.primary}
            placeholderColor={theme.textMuted}
            onInput={function onFromInput(value: string) {
              setFromText(value)
              setError(null)
              setFocusRow('from')
            }}
          />
        </box>

        <box flexDirection="row" gap={1} alignItems="center">
          <text
            content={displayText(`${focusRow === 'to' ? '●' : '○'} To:`)}
            fg={focusRow === 'to' ? theme.primary : theme.text}
          />
          <input
            ref={toRef}
            width={28}
            value={toText}
            placeholder="now / end / date"
            backgroundColor={theme.backgroundElement}
            focusedBackgroundColor={theme.backgroundElement}
            textColor={theme.text}
            focusedTextColor={theme.text}
            cursorColor={theme.primary}
            placeholderColor={theme.textMuted}
            onInput={function onToInput(value: string) {
              setToText(value)
              setError(null)
              setFocusRow('to')
            }}
          />
        </box>

        <text
          content={displayText(`${focusRow === 'presets' ? '●' : '○'} Presets:`)}
          fg={focusRow === 'presets' ? theme.primary : theme.text}
        />
        {TIME_RANGE_PRESETS.map((preset, index) => {
          const selected = focusRow === 'presets' && selectedPresetIndex === index
          return (
            <text
              key={preset.id}
              content={displayText(`  ${selected ? '●' : '○'} ${preset.label}`)}
              fg={selected ? theme.primary : theme.text}
            />
          )
        })}

        <text
          content={displayText(`${focusRow === 'anchor' ? '●' : '○'} Relative to: ${anchorLabel}`)}
          fg={focusRow === 'anchor' ? theme.primary : theme.text}
        />
        <text
          content={displayText(
            `${focusRow === 'zone' ? '●' : '○'} Zone: ${zone === 'local' ? 'Local' : 'UTC'}`,
          )}
          fg={focusRow === 'zone' ? theme.primary : theme.text}
        />

        {preview != null ? (
          <box gap={0}>
            <text content={displayText(`expr:  ${preview.expressions}`)} fg={theme.textMuted} />
            <text content={displayText(`local: ${preview.local}`)} fg={theme.textMuted} />
            <text content={displayText(`UTC:   ${preview.utc}`)} fg={theme.textMuted} />
          </box>
        ) : null}

        {error != null ? <text content={displayText(error)} fg={theme.error} /> : null}
        <text
          content={
            isPending ? 'updating…' : 'tab rows · ←→ change · enter apply · x clear · esc cancel'
          }
          fg={theme.textMuted}
        />
        <text
          content={displayText('Range is fixed at apply — it does not slide with the clock.')}
          fg={theme.textMuted}
        />
      </box>
    </Dialog>
  )
}

function outsideCoverageMessage(input: {
  coverage: LogFileCoverage
  zone: TimeZoneMode
  nowMs: number
  endMs: number
  fromText: string
  toText: string
  anchor: TimeRangeAnchor
}): string {
  const fromParsed = parseTimeBoundInput(input.fromText, input.zone)
  const toParsed = parseTimeBoundInput(input.toText, input.zone)
  let fromMs: number | null = null
  let toMs: number | null = null
  if (fromParsed.ok) {
    fromMs = resolveBound(fromParsed.bound, input.nowMs, input.endMs)
  }
  if (toParsed.ok) {
    toMs = resolveBound(toParsed.bound, input.nowMs, input.endMs)
  }
  const exprUsesNow =
    input.fromText.trim().startsWith('now') || input.toText.trim().startsWith('now')
  const nowAnchoredPastFile =
    (input.anchor === 'now' || exprUsesNow) &&
    rangeIsEntirelyAfterFile({ fromMs, toMs }, input.coverage)
  return formatNoLinesInRangeMessage({
    coverage: input.coverage,
    zone: input.zone,
    nowAnchoredPastFile,
    anchorAtLogEndKey: LOG_TIME_RANGE_ANCHOR_HINT_KEY,
  })
}
