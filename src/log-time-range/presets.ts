import { resolvePresetDuration } from './resolve'
import type { TimeRangeAnchor, TimeRangePresetId } from './types'
import { TIME_RANGE_PRESETS } from './types'

export type ResolvePresetResult = {
  fromExpression: string
  toExpression: string
  fromMs: number
  toMs: number
} | null

/**
 * Resolve a preset against an explicit anchor (injected now / file end).
 * `all` → null (clear range).
 */
export function resolvePreset(
  presetId: TimeRangePresetId,
  anchor: TimeRangeAnchor,
  nowMs: number,
  endMs: number,
): ResolvePresetResult {
  const preset = TIME_RANGE_PRESETS.find((entry) => entry.id === presetId)
  if (preset == null || preset.durationMs == null) {
    return null
  }
  if (!Number.isFinite(nowMs) || !Number.isFinite(endMs)) {
    return null
  }
  return resolvePresetDuration({
    durationMs: preset.durationMs,
    anchor,
    nowMs,
    endMs,
  })
}
