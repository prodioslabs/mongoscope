import type {
  BuildHostMetricsResult,
  HostCpuCounters,
  HostMetricSample,
  HostMetricsView,
  HostMemorySnapshot,
  ProcessCpuCounters,
  ProcessMemSnapshot,
} from './types'

const KB_TO_BYTES = 1024

/**
 * Build display metrics from previous + current slim samples.
 * First sample is baseline only (waiting). Counter decrease resets CPU deltas
 * for one interval without inventing zeros.
 */
export function buildHostMetrics(
  previous: HostMetricSample | null,
  current: HostMetricSample,
): BuildHostMetricsResult {
  if (previous == null) {
    return {
      view: emptyView(true),
      sample: current,
    }
  }

  const hostCpuPercent = hostCpuPercentFromDelta(previous.hostCpu, current.hostCpu)
  const processCpuPercent = processCpuPercentFromDelta(previous.processCpu, current.processCpu)

  return {
    view: {
      hostCpuPercent,
      hostMemoryUsedBytes: memoryUsedBytes(current.hostMemory),
      hostMemoryAvailableBytes: memoryAvailableBytes(current.hostMemory),
      processCpuPercent,
      processResidentMb: current.processMem?.residentMb ?? null,
      baselinePending: false,
    },
    sample: current,
  }
}

export function emptyHostMetricSample(): HostMetricSample {
  return {
    hostCpu: null,
    hostMemory: null,
    processCpu: null,
    processMem: null,
  }
}

export function mergeHostMetricSample(
  system: { hostCpu: HostCpuCounters | null; hostMemory: HostMemorySnapshot | null },
  process: { processCpu: ProcessCpuCounters | null; processMem: ProcessMemSnapshot | null },
): HostMetricSample {
  return {
    hostCpu: system.hostCpu,
    hostMemory: system.hostMemory,
    processCpu: process.processCpu,
    processMem: process.processMem,
  }
}

function emptyView(baselinePending: boolean): HostMetricsView {
  return {
    hostCpuPercent: null,
    hostMemoryUsedBytes: null,
    hostMemoryAvailableBytes: null,
    processCpuPercent: null,
    processResidentMb: null,
    baselinePending,
  }
}

/**
 * Busy = user+nice+system+irq+softirq+steal (iowait excluded from busy).
 * Total = busy + idle + iowait.
 */
function hostCpuPercentFromDelta(
  previous: HostCpuCounters | null,
  current: HostCpuCounters | null,
): number | null {
  if (previous == null || current == null) {
    return null
  }
  if (hostCpuDecreased(previous, current)) {
    return null
  }

  const prevBusy = hostBusyMs(previous)
  const nextBusy = hostBusyMs(current)
  const prevTotal = prevBusy + previous.idleMs + previous.iowaitMs
  const nextTotal = nextBusy + current.idleMs + current.iowaitMs
  const busyDelta = nextBusy - prevBusy
  const totalDelta = nextTotal - prevTotal
  if (totalDelta <= 0) {
    return null
  }
  return (busyDelta / totalDelta) * 100
}

function processCpuPercentFromDelta(
  previous: ProcessCpuCounters | null,
  current: ProcessCpuCounters | null,
): number | null {
  if (previous == null || current == null) {
    return null
  }
  if (
    current.userTimeUs < previous.userTimeUs ||
    current.systemTimeUs < previous.systemTimeUs ||
    current.uptimeMillis < previous.uptimeMillis
  ) {
    return null
  }

  const cpuDeltaUs =
    current.userTimeUs -
    previous.userTimeUs +
    (current.systemTimeUs - previous.systemTimeUs)
  const wallDeltaMs = current.uptimeMillis - previous.uptimeMillis
  if (wallDeltaMs <= 0) {
    return null
  }
  return (cpuDeltaUs / (wallDeltaMs * 1000)) * 100
}

function hostBusyMs(cpu: HostCpuCounters): number {
  return cpu.userMs + cpu.niceMs + cpu.systemMs + cpu.irqMs + cpu.softirqMs + cpu.stealMs
}

function hostCpuDecreased(previous: HostCpuCounters, current: HostCpuCounters): boolean {
  return (
    current.userMs < previous.userMs ||
    current.niceMs < previous.niceMs ||
    current.systemMs < previous.systemMs ||
    current.idleMs < previous.idleMs ||
    current.iowaitMs < previous.iowaitMs ||
    current.irqMs < previous.irqMs ||
    current.softirqMs < previous.softirqMs ||
    current.stealMs < previous.stealMs
  )
}

function memoryUsedBytes(memory: HostMemorySnapshot | null): number | null {
  if (memory == null) {
    return null
  }
  const usedKb = memory.memTotalKb - memory.memAvailableKb
  if (usedKb < 0) {
    return null
  }
  return usedKb * KB_TO_BYTES
}

function memoryAvailableBytes(memory: HostMemorySnapshot | null): number | null {
  if (memory == null) {
    return null
  }
  return memory.memAvailableKb * KB_TO_BYTES
}
