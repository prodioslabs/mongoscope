import { asRecord, isRecord } from '../lib/is-record'
import { optionalNumber } from '../lib/optional-number'
import type { HostCpuCounters, HostMemorySnapshot } from './types'

export type ParsedSystemMetrics = {
  hostCpu: HostCpuCounters | null
  hostMemory: HostMemorySnapshot | null
}

/**
 * Narrow extract from getDiagnosticData — only systemMetrics.cpu / .memory fields.
 * Discards the rest of the document (including hostnames and mount paths).
 */
export function parseSystemMetricsFromDiagnosticData(result: unknown): ParsedSystemMetrics {
  if (!isRecord(result)) {
    return { hostCpu: null, hostMemory: null }
  }
  const data = asRecord(result.data)
  if (data == null) {
    return { hostCpu: null, hostMemory: null }
  }
  return parseSystemMetrics(data.systemMetrics)
}

export function parseSystemMetrics(systemMetrics: unknown): ParsedSystemMetrics {
  if (!isRecord(systemMetrics)) {
    return { hostCpu: null, hostMemory: null }
  }
  return {
    hostCpu: parseHostCpu(systemMetrics.cpu),
    hostMemory: parseHostMemory(systemMetrics.memory),
  }
}

function parseHostCpu(cpu: unknown): HostCpuCounters | null {
  const record = asRecord(cpu)
  if (record == null) {
    return null
  }
  const userMs = requiredNonNegative(record.user_ms)
  const niceMs = requiredNonNegative(record.nice_ms)
  const systemMs = requiredNonNegative(record.system_ms)
  const idleMs = requiredNonNegative(record.idle_ms)
  const iowaitMs = requiredNonNegative(record.iowait_ms)
  const irqMs = requiredNonNegative(record.irq_ms)
  const softirqMs = requiredNonNegative(record.softirq_ms)
  const stealMs = requiredNonNegative(record.steal_ms)
  if (
    userMs == null ||
    niceMs == null ||
    systemMs == null ||
    idleMs == null ||
    iowaitMs == null ||
    irqMs == null ||
    softirqMs == null ||
    stealMs == null
  ) {
    return null
  }
  return {
    userMs,
    niceMs,
    systemMs,
    idleMs,
    iowaitMs,
    irqMs,
    softirqMs,
    stealMs,
  }
}

function parseHostMemory(memory: unknown): HostMemorySnapshot | null {
  const record = asRecord(memory)
  if (record == null) {
    return null
  }
  const memTotalKb = requiredNonNegative(record.MemTotal_kb)
  const memAvailableKb = requiredNonNegative(record.MemAvailable_kb)
  if (memTotalKb == null || memAvailableKb == null) {
    return null
  }
  return { memTotalKb, memAvailableKb }
}

function requiredNonNegative(value: unknown): number | null {
  const n = optionalNumber(value)
  if (n == null || n < 0) {
    return null
  }
  return n
}
