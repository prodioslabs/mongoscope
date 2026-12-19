import { describe, expect, it } from 'vitest'
import { buildHostMetrics, mergeHostMetricSample } from './delta'
import diagnosticLinux from './fixtures/diagnostic-data-linux.json'
import diagnosticLinuxSecond from './fixtures/diagnostic-data-linux-second.json'
import serverStatusProcess from './fixtures/server-status-process.json'
import { parseSystemMetricsFromDiagnosticData } from './parse-system-metrics'
import { parseProcessMetricsFromServerStatus } from './process-from-server-status'
import type { HostMetricSample } from './types'

function sampleFromFixtures(
  diagnostic: unknown,
  serverStatus: unknown,
): HostMetricSample {
  return mergeHostMetricSample(
    parseSystemMetricsFromDiagnosticData(diagnostic),
    parseProcessMetricsFromServerStatus(serverStatus),
  )
}

describe('buildHostMetrics', () => {
  it('returns baselinePending on the first sample without inventing zeros', () => {
    const current = sampleFromFixtures(diagnosticLinux, serverStatusProcess)
    const result = buildHostMetrics(null, current)
    expect(result.view).toEqual({
      hostCpuPercent: null,
      hostMemoryUsedBytes: null,
      hostMemoryAvailableBytes: null,
      processCpuPercent: null,
      processResidentMb: null,
      baselinePending: true,
    })
    expect(result.sample).toBe(current)
  })

  it('computes host and process CPU percent from consecutive samples', () => {
    const first = sampleFromFixtures(diagnosticLinux, serverStatusProcess)
    const secondServerStatus = {
      ...serverStatusProcess,
      uptimeMillis: serverStatusProcess.uptimeMillis + 1011,
      extra_info: {
        ...serverStatusProcess.extra_info,
        user_time_us: serverStatusProcess.extra_info.user_time_us + 4980,
        system_time_us: serverStatusProcess.extra_info.system_time_us + 151,
      },
      mem: { ...serverStatusProcess.mem, resident: 186 },
    }
    const second = sampleFromFixtures(diagnosticLinuxSecond, secondServerStatus)

    const result = buildHostMetrics(first, second)
    expect(result.view.baselinePending).toBe(false)
    expect(result.view.hostCpuPercent).not.toBeNull()
    expect(result.view.hostCpuPercent!).toBeGreaterThan(0)
    expect(result.view.hostCpuPercent!).toBeLessThan(100)
    // busy delta = 1040+0+120+40+30+0 = 1230; total delta = 1230+5120+1790 = 8140
    expect(result.view.hostCpuPercent!).toBeCloseTo((1230 / 8140) * 100, 5)
    // process: (4980+151) / (1011*1000) * 100
    expect(result.view.processCpuPercent!).toBeCloseTo((5131 / 1_011_000) * 100, 5)
    expect(result.view.hostMemoryAvailableBytes).toBe(9_824_416 * 1024)
    expect(result.view.hostMemoryUsedBytes).toBe((16_146_648 - 9_824_416) * 1024)
    expect(result.view.processResidentMb).toBe(186)
  })

  it('returns null CPU percents when counters decrease (restart / wraparound)', () => {
    const previous: HostMetricSample = {
      hostCpu: {
        userMs: 5000,
        niceMs: 0,
        systemMs: 1000,
        idleMs: 10_000,
        iowaitMs: 100,
        irqMs: 0,
        softirqMs: 0,
        stealMs: 0,
      },
      hostMemory: { memTotalKb: 1000, memAvailableKb: 400 },
      processCpu: { userTimeUs: 50_000, systemTimeUs: 10_000, uptimeMillis: 60_000 },
      processMem: { residentMb: 100 },
    }
    const current: HostMetricSample = {
      hostCpu: {
        userMs: 100,
        niceMs: 0,
        systemMs: 20,
        idleMs: 200,
        iowaitMs: 10,
        irqMs: 0,
        softirqMs: 0,
        stealMs: 0,
      },
      hostMemory: { memTotalKb: 1000, memAvailableKb: 350 },
      processCpu: { userTimeUs: 200, systemTimeUs: 50, uptimeMillis: 1000 },
      processMem: { residentMb: 80 },
    }

    const result = buildHostMetrics(previous, current)
    expect(result.view.baselinePending).toBe(false)
    expect(result.view.hostCpuPercent).toBeNull()
    expect(result.view.processCpuPercent).toBeNull()
    expect(result.view.hostMemoryAvailableBytes).toBe(350 * 1024)
    expect(result.view.processResidentMb).toBe(80)
    expect(result.sample).toBe(current)
  })

  it('leaves individual metrics unavailable when fields are missing', () => {
    const previous: HostMetricSample = {
      hostCpu: null,
      hostMemory: null,
      processCpu: null,
      processMem: null,
    }
    const current: HostMetricSample = {
      hostCpu: null,
      hostMemory: { memTotalKb: 2000, memAvailableKb: 800 },
      processCpu: null,
      processMem: { residentMb: 64 },
    }
    const result = buildHostMetrics(previous, current)
    expect(result.view.hostCpuPercent).toBeNull()
    expect(result.view.processCpuPercent).toBeNull()
    expect(result.view.hostMemoryUsedBytes).toBe(1200 * 1024)
    expect(result.view.hostMemoryAvailableBytes).toBe(800 * 1024)
    expect(result.view.processResidentMb).toBe(64)
  })
})
