import { formatBytes } from '../lib/format-bytes'

export function formatCpuPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return 'unavailable'
  }
  const clamped = Math.max(0, value)
  if (clamped < 10) {
    return `${clamped.toFixed(1)}%`
  }
  return `${Math.round(clamped)}%`
}

export function formatHostMemory(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) {
    return 'unavailable'
  }
  return formatBytes(bytes)
}

/** Format mongod RSS from serverStatus.mem.resident (MB). */
export function formatProcessRssMb(residentMb: number | null | undefined): string {
  if (residentMb == null || !Number.isFinite(residentMb)) {
    return 'unavailable'
  }
  return formatBytes(residentMb * 1024 * 1024)
}
