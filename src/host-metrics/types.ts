import type { PanelError } from '../lib/panel-error'

export type HostMetricsPanelError = PanelError

/** Cumulative host CPU counters from systemMetrics.cpu (milliseconds). */
export type HostCpuCounters = {
  userMs: number
  niceMs: number
  systemMs: number
  idleMs: number
  iowaitMs: number
  irqMs: number
  softirqMs: number
  stealMs: number
}

/** Instantaneous host memory from systemMetrics.memory (kilobytes). */
export type HostMemorySnapshot = {
  memTotalKb: number
  memAvailableKb: number
}

/** Cumulative mongod process CPU from serverStatus.extra_info + uptimeMillis. */
export type ProcessCpuCounters = {
  userTimeUs: number
  systemTimeUs: number
  uptimeMillis: number
}

/** Instantaneous mongod RSS from serverStatus.mem.resident (megabytes). */
export type ProcessMemSnapshot = {
  residentMb: number
}

/**
 * Slim counters retained between polls for delta CPU%.
 * Never store raw getDiagnosticData, hostnames, or mount paths.
 */
export type HostMetricSample = {
  hostCpu: HostCpuCounters | null
  hostMemory: HostMemorySnapshot | null
  processCpu: ProcessCpuCounters | null
  processMem: ProcessMemSnapshot | null
}

/** Display-ready metrics for the Live Ops host card. */
export type HostMetricsView = {
  hostCpuPercent: number | null
  hostMemoryUsedBytes: number | null
  hostMemoryAvailableBytes: number | null
  processCpuPercent: number | null
  processResidentMb: number | null
  /** True until the second successful sample establishes CPU deltas. */
  baselinePending: boolean
}

export type BuildHostMetricsResult = {
  view: HostMetricsView
  sample: HostMetricSample
}
