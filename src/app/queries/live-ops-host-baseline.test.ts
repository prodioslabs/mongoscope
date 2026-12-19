import { describe, expect, it } from 'vitest'
import type { HostMetricSample } from '../../host-metrics'
import { advanceHostMetricsBaseline, retainOnlyGeneration } from './live-ops-host-baseline'

function sample(overrides: Partial<HostMetricSample> = {}): HostMetricSample {
  return {
    hostCpu: {
      userMs: 100,
      niceMs: 0,
      systemMs: 50,
      idleMs: 850,
      iowaitMs: 0,
      irqMs: 0,
      softirqMs: 0,
      stealMs: 0,
    },
    hostMemory: { memTotalKb: 1000, memAvailableKb: 400 },
    processCpu: { userTimeUs: 1000, systemTimeUs: 500, uptimeMillis: 1000 },
    processMem: { residentMb: 100 },
    ...overrides,
  }
}

describe('retainOnlyGeneration', () => {
  it('keeps only the active generation entry', () => {
    const map = new Map<number, string>([
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
    ])
    retainOnlyGeneration(map, 2)
    expect([...map.entries()]).toEqual([[2, 'b']])
  })
})

describe('advanceHostMetricsBaseline', () => {
  it('returns null and leaves the map alone when the sample is missing', () => {
    const map = new Map<number, HostMetricSample>()
    expect(advanceHostMetricsBaseline(map, 1, null)).toBeNull()
    expect(map.size).toBe(0)
  })

  it('baselines the first sample then yields CPU percents on the second', () => {
    const map = new Map<number, HostMetricSample>()
    const first = advanceHostMetricsBaseline(map, 7, sample())
    expect(first?.baselinePending).toBe(true)
    expect(first?.hostCpuPercent).toBeNull()
    expect(map.has(7)).toBe(true)

    const second = advanceHostMetricsBaseline(
      map,
      7,
      sample({
        hostCpu: {
          userMs: 200,
          niceMs: 0,
          systemMs: 100,
          idleMs: 1700,
          iowaitMs: 0,
          irqMs: 0,
          softirqMs: 0,
          stealMs: 0,
        },
        processCpu: { userTimeUs: 2000, systemTimeUs: 1000, uptimeMillis: 2000 },
      }),
    )
    expect(second?.baselinePending).toBe(false)
    expect(second?.hostCpuPercent).not.toBeNull()
    expect(second?.processCpuPercent).not.toBeNull()
  })

  it('prunes stale generations when advancing', () => {
    const map = new Map<number, HostMetricSample>([[1, sample()]])
    advanceHostMetricsBaseline(map, 2, sample())
    expect([...map.keys()]).toEqual([2])
  })
})
