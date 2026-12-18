import { describe, expect, it } from 'vitest'
import serverStatusProcess from './fixtures/server-status-process.json'
import { parseProcessMetricsFromServerStatus } from './process-from-server-status'

describe('parseProcessMetricsFromServerStatus', () => {
  it('extracts process CPU counters and RSS from serverStatus', () => {
    const parsed = parseProcessMetricsFromServerStatus(serverStatusProcess)
    expect(parsed.processCpu).toEqual({
      userTimeUs: 7_709_521,
      systemTimeUs: 2_654_114,
      uptimeMillis: 1_892_322,
    })
    expect(parsed.processMem).toEqual({ residentMb: 185 })
  })

  it('returns nulls when extra_info or mem fields are missing', () => {
    expect(parseProcessMetricsFromServerStatus(null)).toEqual({
      processCpu: null,
      processMem: null,
    })
    expect(
      parseProcessMetricsFromServerStatus({
        uptimeMillis: 1000,
        mem: { resident: 64 },
      }),
    ).toEqual({
      processCpu: null,
      processMem: { residentMb: 64 },
    })
    expect(
      parseProcessMetricsFromServerStatus({
        uptimeMillis: 1000,
        extra_info: { user_time_us: 10, system_time_us: 5 },
      }),
    ).toEqual({
      processCpu: {
        userTimeUs: 10,
        systemTimeUs: 5,
        uptimeMillis: 1000,
      },
      processMem: null,
    })
  })
})
