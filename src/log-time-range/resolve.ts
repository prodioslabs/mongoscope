import { parseTimeBoundInput } from './parse-bound'
import { rangeOverlapsCoverage } from './validate'
import type {
  AppliedLogTimeRange,
  LogFileCoverage,
  ParsedTimeBound,
  ResolveTimeRangeResult,
  TimeRangeAnchor,
  TimeZoneMode,
} from './types'

export type ResolveTimeRangeInput = {
  fromText: string
  toText: string
  zone: TimeZoneMode
  anchor: TimeRangeAnchor
  /** Injected wall clock — never Date.now() inside this module. */
  nowMs: number
  /** Newest timestamp in the log file. */
  endMs: number
  coverage: LogFileCoverage | null
}

/**
 * Parse expressions and resolve relative bounds once against injected `nowMs` / `endMs`.
 */
export function resolveTimeRangeInput(input: ResolveTimeRangeInput): ResolveTimeRangeResult {
  const fromParsed = parseTimeBoundInput(input.fromText, input.zone)
  if (!fromParsed.ok) {
    return { ok: false, error: `from: ${fromParsed.error}` }
  }
  const toParsed = parseTimeBoundInput(input.toText, input.zone)
  if (!toParsed.ok) {
    return { ok: false, error: `to: ${toParsed.error}` }
  }

  if (fromParsed.bound.kind === 'empty' && toParsed.bound.kind === 'empty') {
    return { ok: true, range: null }
  }

  const fromMs = resolveBound(fromParsed.bound, input.nowMs, input.endMs)
  const toMs = resolveBound(toParsed.bound, input.nowMs, input.endMs)

  if (fromMs != null && toMs != null && fromMs > toMs) {
    return { ok: false, error: 'from must be before or equal to to' }
  }

  const applied: AppliedLogTimeRange = {
    fromExpression: input.fromText.trim(),
    toExpression: input.toText.trim(),
    fromMs,
    toMs,
    zone: input.zone,
    anchor: input.anchor,
  }

  if (input.coverage == null) {
    return { ok: false, error: 'could not read log file coverage' }
  }

  if (!rangeOverlapsCoverage({ fromMs, toMs }, input.coverage)) {
    return { ok: false, error: 'range is outside the log file coverage' }
  }

  return { ok: true, range: applied }
}

export function resolveBound(bound: ParsedTimeBound, nowMs: number, endMs: number): number | null {
  switch (bound.kind) {
    case 'empty': {
      return null
    }
    case 'absolute': {
      return bound.ms
    }
    case 'relative-now': {
      return nowMs + bound.offsetMs
    }
    case 'relative-end': {
      return endMs + bound.offsetMs
    }
  }
}

export type ResolvePresetInput = {
  durationMs: number
  anchor: TimeRangeAnchor
  nowMs: number
  endMs: number
}

/** Preset → absolute range + expressions that round-trip through the grammar. */
export function resolvePresetDuration(input: ResolvePresetInput): {
  fromExpression: string
  toExpression: string
  fromMs: number
  toMs: number
} {
  if (input.anchor === 'now') {
    const toMs = input.nowMs
    const fromMs = input.nowMs - input.durationMs
    return {
      fromExpression: `now-${formatDurationExpression(input.durationMs)}`,
      toExpression: 'now',
      fromMs,
      toMs,
    }
  }
  const toMs = input.endMs
  const fromMs = input.endMs - input.durationMs
  return {
    fromExpression: `end-${formatDurationExpression(input.durationMs)}`,
    toExpression: 'end',
    fromMs,
    toMs,
  }
}

function formatDurationExpression(durationMs: number): string {
  const week = 7 * 24 * 60 * 60_000
  const day = 24 * 60 * 60_000
  const hour = 60 * 60_000
  const minute = 60_000
  if (durationMs % week === 0) {
    return `${durationMs / week}w`
  }
  if (durationMs % day === 0) {
    return `${durationMs / day}d`
  }
  if (durationMs % hour === 0) {
    return `${durationMs / hour}h`
  }
  if (durationMs % minute === 0) {
    return `${durationMs / minute}m`
  }
  return `${Math.round(durationMs / 1000)}s`
}
