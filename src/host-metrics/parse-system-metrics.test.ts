import { describe, expect, it } from 'vitest'
import diagnosticLinux from './fixtures/diagnostic-data-linux.json'
import {
  parseSystemMetrics,
  parseSystemMetricsFromDiagnosticData,
} from './parse-system-metrics'

describe('parseSystemMetricsFromDiagnosticData', () => {
  it('extracts host cpu and memory from a redacted Linux fixture', () => {
    const parsed = parseSystemMetricsFromDiagnosticData(diagnosticLinux)
    expect(parsed.hostCpu).toEqual({
      userMs: 1_535_740,
      niceMs: 26_070,
      systemMs: 274_230,
      idleMs: 9_829_730,
      iowaitMs: 3_662_960,
      irqMs: 80_030,
      softirqMs: 34_640,
      stealMs: 0,
    })
    expect(parsed.hostMemory).toEqual({
      memTotalKb: 16_146_648,
      memAvailableKb: 9_846_448,
    })
  })

  it('returns nulls when systemMetrics is missing (FTDC disabled stand-in)', () => {
    expect(parseSystemMetricsFromDiagnosticData({ data: {}, ok: 1 })).toEqual({
      hostCpu: null,
      hostMemory: null,
    })
    expect(parseSystemMetricsFromDiagnosticData({ data: { systemMetrics: {} }, ok: 1 })).toEqual({
      hostCpu: null,
      hostMemory: null,
    })
    expect(parseSystemMetrics(null)).toEqual({ hostCpu: null, hostMemory: null })
  })

  it('returns null hostCpu when a required field is missing', () => {
    const parsed = parseSystemMetrics({
      cpu: {
        user_ms: 100,
        nice_ms: 0,
        system_ms: 10,
        idle_ms: 500,
        // iowait_ms missing
        irq_ms: 0,
        softirq_ms: 0,
        steal_ms: 0,
      },
      memory: {
        MemTotal_kb: 1000,
        MemAvailable_kb: 400,
      },
    })
    expect(parsed.hostCpu).toBeNull()
    expect(parsed.hostMemory).toEqual({ memTotalKb: 1000, memAvailableKb: 400 })
  })
})
