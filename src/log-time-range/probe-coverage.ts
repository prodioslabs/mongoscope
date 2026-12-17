import { open, stat } from 'node:fs/promises'
import { isRecord } from '../lib/is-record'
import { parseIsoTimestampBytes, scanHotFields } from '../parser/scanner'
import type { LogFileCoverage } from './types'

const CHAR_LF = 0x0a
const PREFIX = '{"t":{"$date":"'
const PREFIX_BYTES = new TextEncoder().encode(PREFIX)
/** Enough for a long JSON line when probing first/last timestamps. */
const PROBE_READ_BYTES = 64 * 1024

/**
 * Cheap file coverage: timestamps from the first and last complete lines.
 * No full parse. Returns null when the file is empty or has no timed lines.
 */
export async function probeLogFileCoverage(path: string): Promise<LogFileCoverage | null> {
  const info = await stat(path)
  const fileSizeBytes = info.size
  if (fileSizeBytes === 0) {
    return null
  }

  const fh = await open(path, 'r')
  try {
    const first = await readFirstCompleteLine(fh, fileSizeBytes)
    const last = await readLastCompleteLine(fh, fileSizeBytes)
    if (first == null || last == null) {
      return null
    }

    const firstTimestampMs = timestampFromLineBytes(first)
    const lastTimestampMs = timestampFromLineBytes(last)
    if (!Number.isFinite(firstTimestampMs) || !Number.isFinite(lastTimestampMs)) {
      return null
    }

    return {
      firstTimestampMs,
      lastTimestampMs,
      fileSizeBytes,
    }
  } finally {
    await fh.close()
  }
}

function timestampFromLineBytes(line: Uint8Array): number {
  const hot = scanHotFields(line, 0, line.length)
  if (hot != null) {
    return hot.timestamp
  }

  // Prefix-only extract when fields are reordered (still starts with t.$date in practice).
  if (line.length > PREFIX_BYTES.length) {
    let matches = true
    for (let i = 0; i < PREFIX_BYTES.length; i++) {
      if (line[i] !== PREFIX_BYTES[i]) {
        matches = false
        break
      }
    }
    if (matches) {
      const tsStart = PREFIX_BYTES.length
      let tsEnd = tsStart
      while (tsEnd < line.length && line[tsEnd] !== 0x22) {
        tsEnd++
      }
      if (tsEnd > tsStart) {
        return parseIsoTimestampBytes(line, tsStart, tsEnd)
      }
    }
  }

  try {
    const text = new TextDecoder().decode(line)
    const parsed: unknown = JSON.parse(text)
    if (isRecord(parsed) && 't' in parsed) {
      const t = parsed.t
      if (typeof t === 'string') {
        return Date.parse(t)
      }
      if (isRecord(t) && typeof t.$date === 'string') {
        return Date.parse(t.$date)
      }
    }
  } catch {
    // ignore
  }

  return Number.NaN
}

async function readFirstCompleteLine(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
): Promise<Uint8Array | null> {
  const length = Math.min(PROBE_READ_BYTES, fileSize)
  const buf = Buffer.allocUnsafe(length)
  const { bytesRead } = await fh.read(buf, 0, length, 0)
  if (bytesRead === 0) {
    return null
  }
  const slice = buf.subarray(0, bytesRead)
  const lf = indexOfByte(slice, CHAR_LF)
  if (lf >= 0) {
    return Uint8Array.from(slice.subarray(0, lf))
  }
  // Single-line file with no trailing newline.
  if (bytesRead === fileSize) {
    return Uint8Array.from(slice)
  }
  return null
}

async function readLastCompleteLine(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
): Promise<Uint8Array | null> {
  const length = Math.min(PROBE_READ_BYTES, fileSize)
  const start = fileSize - length
  const buf = Buffer.allocUnsafe(length)
  const { bytesRead } = await fh.read(buf, 0, length, start)
  if (bytesRead === 0) {
    return null
  }
  const slice = buf.subarray(0, bytesRead)

  // Walk back from end, skip trailing LFs, then find previous LF.
  let end = slice.length
  while (end > 0 && slice[end - 1] === CHAR_LF) {
    end--
  }
  if (end === 0) {
    return null
  }
  let begin = end - 1
  while (begin >= 0 && slice[begin] !== CHAR_LF) {
    begin--
  }
  const lineStart = begin + 1
  if (start > 0 && begin < 0) {
    // Line extends before the probe window — treat as incomplete.
    return null
  }
  return Uint8Array.from(slice.subarray(lineStart, end))
}

function indexOfByte(buf: Uint8Array, value: number): number {
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === value) {
      return i
    }
  }
  return -1
}
