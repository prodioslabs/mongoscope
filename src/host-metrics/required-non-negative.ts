import { optionalNumber } from '../lib/optional-number'

export function requiredNonNegative(value: unknown): number | null {
  const n = optionalNumber(value)
  if (n == null || n < 0) {
    return null
  }
  return n
}
