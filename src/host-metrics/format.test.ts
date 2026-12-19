import { describe, expect, it } from 'vitest'
import { formatCpuPercent, formatHostMemory, formatProcessRssMb } from './format'

describe('formatCpuPercent', () => {
  it('shows unavailable for missing values, never zero', () => {
    expect(formatCpuPercent(null)).toBe('unavailable')
    expect(formatCpuPercent(undefined)).toBe('unavailable')
    expect(formatCpuPercent(Number.NaN)).toBe('unavailable')
  })

  it('formats small percents with one decimal and larger as integers', () => {
    expect(formatCpuPercent(0)).toBe('0.0%')
    expect(formatCpuPercent(1.23)).toBe('1.2%')
    expect(formatCpuPercent(12.6)).toBe('13%')
  })
})

describe('formatHostMemory', () => {
  it('shows unavailable for missing values', () => {
    expect(formatHostMemory(null)).toBe('unavailable')
  })

  it('formats bytes via formatBytes', () => {
    expect(formatHostMemory(1024 * 1024)).toBe('1.0 MiB')
  })
})

describe('formatProcessRssMb', () => {
  it('shows unavailable for missing values', () => {
    expect(formatProcessRssMb(null)).toBe('unavailable')
  })

  it('formats resident MB as binary units', () => {
    expect(formatProcessRssMb(185)).toBe('185 MiB')
  })
})
