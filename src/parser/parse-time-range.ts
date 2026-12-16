import { open, stat } from 'node:fs/promises'
import type { LogTimeRange } from '../log-time-range/types'
import { timestampInRange } from '../log-time-range/validate'
import { flushCarry, scanBuffer, scanHotFields } from './scanner'
import { LogStore } from './store'
import { MAX_READ_BYTES } from './parse-tail'

const CHAR_LF = 0x0a
const LINE_PROBE_BYTES = 256 * 1024

export type ParseLogFileTimeRangeOptions = {
  range: LogTimeRange
  maxBytes?: number
  onProgress?: (progress: { bytesRead: number; rowCount: number }) => void
  storePath?: string
}

export type ParseLogFileTimeRangeResult = {
  store: LogStore
  untimedLineCount: number
  truncatedByByteCap: boolean
  matchedLineCount: number
  /** Absolute file offsets of the bytes that were read (after partial-line skip). */
  windowStart: number
  windowEnd: number
}

/**
 * Index log lines whose timestamps fall in `range`, reading at most `maxBytes`
 * (default {@link MAX_READ_BYTES}). Prefers the newest portion when the needed
 * span exceeds the cap.
 */
export async function parseLogFileTimeRange(
  path: string,
  options: ParseLogFileTimeRangeOptions,
): Promise<ParseLogFileTimeRangeResult> {
  const maxBytes = Math.max(1, Math.min(options.maxBytes ?? MAX_READ_BYTES, MAX_READ_BYTES))
  const onProgress = options.onProgress
  const storePath = options.storePath ?? path
  const info = await stat(path)
  const fileSize = info.size

  if (fileSize === 0) {
    const empty = new LogStore(storePath)
    empty.byteLength = 0
    onProgress?.({ bytesRead: 0, rowCount: 0 })
    return {
      store: empty,
      untimedLineCount: 0,
      truncatedByByteCap: false,
      matchedLineCount: 0,
      windowStart: 0,
      windowEnd: 0,
    }
  }

  const fh = await open(path, 'r')
  try {
    const bounds = await locateRangeByteWindow(fh, fileSize, options.range, maxBytes)
    const { start, end, truncatedByByteCap } = bounds
    const length = end - start
    if (length <= 0) {
      const empty = new LogStore(storePath)
      empty.byteLength = fileSize
      onProgress?.({ bytesRead: fileSize, rowCount: 0 })
      return {
        store: empty,
        untimedLineCount: 0,
        truncatedByByteCap,
        matchedLineCount: 0,
        windowStart: start,
        windowEnd: end,
      }
    }

    const buf = Buffer.allocUnsafe(length)
    const { bytesRead } = await fh.read(buf, 0, length, start)
    let bytes: Uint8Array = Uint8Array.from(buf.subarray(0, bytesRead))
    let fileOffsetOfBytes = start

    if (start > 0) {
      const skipped = skipPartialLeadingLine(bytes)
      fileOffsetOfBytes = start + skipped.skipped
      bytes = skipped.bytes
    }

    const temp = new LogStore(storePath)
    let carry: Uint8Array | null = null
    let carryFileOffset = fileOffsetOfBytes
    const chunkSize = 4 * 1024 * 1024
    let offset = 0
    while (offset < bytes.length) {
      const chunkEnd = Math.min(offset + chunkSize, bytes.length)
      const chunk = bytes.subarray(offset, chunkEnd)
      const result = scanBuffer(temp, chunk, fileOffsetOfBytes + offset, carry, carryFileOffset)
      carry = result.carry
      carryFileOffset = result.carryFileOffset
      offset = chunkEnd
      onProgress?.({
        bytesRead: fileOffsetOfBytes + offset,
        rowCount: temp.rowCount,
      })
    }
    flushCarry(temp, carry, carryFileOffset)

    const store = new LogStore(storePath)
    let untimedLineCount = 0
    let matchedLineCount = 0

    for (let row = 0; row < temp.rowCount; row++) {
      const ts = temp.timestamps[row]!
      if (!Number.isFinite(ts)) {
        untimedLineCount++
        continue
      }
      if (!timestampInRange(ts, options.range)) {
        continue
      }
      matchedLineCount++
      const entry = temp.getEntry(row)
      if (entry.kind === 'json') {
        store.pushJson({
          offset: entry.offset,
          length: entry.length,
          timestamp: entry.timestamp,
          severity: entry.severity,
          id: entry.id,
          component: entry.component,
          ctx: entry.ctx,
          msg: entry.msg,
        })
      } else {
        store.pushRaw({
          offset: entry.offset,
          length: entry.length,
          text: entry.msg,
        })
      }
    }

    store.byteLength = fileSize
    onProgress?.({ bytesRead: fileSize, rowCount: store.rowCount })

    return {
      store,
      untimedLineCount,
      truncatedByByteCap,
      matchedLineCount,
      windowStart: fileOffsetOfBytes,
      windowEnd: start + bytesRead,
    }
  } finally {
    await fh.close()
  }
}

type ByteWindow = {
  start: number
  end: number
  truncatedByByteCap: boolean
}

async function locateRangeByteWindow(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
  range: LogTimeRange,
  maxBytes: number,
): Promise<ByteWindow> {
  // Small files: read everything and filter by timestamp (avoids bound-search edge cases).
  if (fileSize <= maxBytes) {
    return { start: 0, end: fileSize, truncatedByByteCap: false }
  }

  const fromMs = range.fromMs
  const toMs = range.toMs

  let start = 0
  let end = fileSize

  if (fromMs != null) {
    start = await lowerBoundOffset(fh, fileSize, fromMs)
  }
  if (toMs != null) {
    end = await upperBoundOffset(fh, fileSize, toMs)
  }

  if (end < start) {
    end = start
  }

  let truncatedByByteCap = false
  if (end - start > maxBytes) {
    truncatedByByteCap = true
    // Prefer newest portion of the requested range.
    start = end - maxBytes
  }

  return { start, end, truncatedByByteCap }
}

/** First byte offset of a line whose timestamp is >= targetMs. */
async function lowerBoundOffset(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
  targetMs: number,
): Promise<number> {
  let lo = 0
  let hi = fileSize
  let answer = fileSize

  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    const probed = await readLineNear(fh, fileSize, mid)
    if (probed == null) {
      hi = mid
      continue
    }
    if (!Number.isFinite(probed.timestamp) || probed.timestamp < targetMs) {
      lo = probed.lineEnd
    } else {
      answer = probed.lineStart
      hi = probed.lineStart
    }
  }

  return answer
}

/** Byte offset just past the last line whose timestamp is <= targetMs. */
async function upperBoundOffset(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
  targetMs: number,
): Promise<number> {
  let lo = 0
  let hi = fileSize
  let answer = 0

  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    const probed = await readLineNear(fh, fileSize, mid)
    if (probed == null) {
      hi = mid
      continue
    }
    if (!Number.isFinite(probed.timestamp) || probed.timestamp <= targetMs) {
      answer = probed.lineEnd
      lo = probed.lineEnd
    } else {
      hi = probed.lineStart
    }
  }

  return answer
}

type ProbedLine = {
  lineStart: number
  lineEnd: number
  timestamp: number
}

async function readLineNear(
  fh: Awaited<ReturnType<typeof open>>,
  fileSize: number,
  approxOffset: number,
): Promise<ProbedLine | null> {
  const readStart = Math.max(0, approxOffset - Math.floor(LINE_PROBE_BYTES / 2))
  const readLen = Math.min(LINE_PROBE_BYTES, fileSize - readStart)
  if (readLen <= 0) {
    return null
  }

  const buf = Buffer.allocUnsafe(readLen)
  const { bytesRead } = await fh.read(buf, 0, readLen, readStart)
  const slice = buf.subarray(0, bytesRead)

  // Find the first complete line at/after the probe mid when mid sits mid-line.
  let lineStartRel = 0
  if (readStart > 0) {
    const firstLf = indexOfByteFrom(slice, CHAR_LF, 0)
    if (firstLf < 0) {
      return null
    }
    lineStartRel = firstLf + 1
  }

  let cursor = lineStartRel
  while (cursor < slice.length) {
    const lf = indexOfByteFrom(slice, CHAR_LF, cursor)
    const lineEndRel = lf < 0 ? slice.length : lf
    const absStart = readStart + cursor
    const absEnd = readStart + lineEndRel + (lf < 0 ? 0 : 1)

    if (absEnd > approxOffset || lf < 0) {
      let end = lineEndRel
      if (end > cursor && slice[end - 1] === 0x0d) {
        end--
      }
      const line = slice.subarray(cursor, end)
      const hot = scanHotFields(line, 0, line.length)
      return {
        lineStart: absStart,
        lineEnd: absEnd,
        timestamp: hot?.timestamp ?? Number.NaN,
      }
    }
    if (lf < 0) {
      break
    }
    cursor = lf + 1
  }

  return null
}

function skipPartialLeadingLine(buf: Uint8Array): { bytes: Uint8Array; skipped: number } {
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === CHAR_LF) {
      return { bytes: buf.subarray(i + 1), skipped: i + 1 }
    }
  }
  return { bytes: new Uint8Array(0), skipped: buf.length }
}

function indexOfByteFrom(buf: Uint8Array, value: number, from: number): number {
  for (let i = from; i < buf.length; i++) {
    if (buf[i] === value) {
      return i
    }
  }
  return -1
}
