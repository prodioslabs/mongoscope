import { asRecord, isRecord } from '../lib/is-record'
import { optionalNumber } from '../lib/optional-number'
import type { ProcessCpuCounters, ProcessMemSnapshot } from './types'

export type ParsedProcessMetrics = {
  processCpu: ProcessCpuCounters | null
  processMem: ProcessMemSnapshot | null
}

/**
 * Narrow extract from serverStatus — extra_info CPU times, uptimeMillis, mem.resident.
 */
export function parseProcessMetricsFromServerStatus(result: unknown): ParsedProcessMetrics {
  if (!isRecord(result)) {
    return { processCpu: null, processMem: null }
  }
  return {
    processCpu: parseProcessCpu(result),
    processMem: parseProcessMem(result),
  }
}

function parseProcessCpu(result: Record<string, unknown>): ProcessCpuCounters | null {
  const extraInfo = asRecord(result.extra_info)
  if (extraInfo == null) {
    return null
  }
  const userTimeUs = requiredNonNegative(extraInfo.user_time_us)
  const systemTimeUs = requiredNonNegative(extraInfo.system_time_us)
  const uptimeMillis = requiredNonNegative(result.uptimeMillis)
  if (userTimeUs == null || systemTimeUs == null || uptimeMillis == null) {
    return null
  }
  return { userTimeUs, systemTimeUs, uptimeMillis }
}

function parseProcessMem(result: Record<string, unknown>): ProcessMemSnapshot | null {
  const mem = asRecord(result.mem)
  if (mem == null) {
    return null
  }
  const residentMb = requiredNonNegative(mem.resident)
  if (residentMb == null) {
    return null
  }
  return { residentMb }
}

function requiredNonNegative(value: unknown): number | null {
  const n = optionalNumber(value)
  if (n == null || n < 0) {
    return null
  }
  return n
}
