import { buildHostMetrics, type HostMetricSample, type HostMetricsView } from '../../host-metrics'

/** Drop map entries from other connection generations to avoid unbounded growth. */
export function retainOnlyGeneration<T>(map: Map<number, T>, generation: number): void {
  for (const key of map.keys()) {
    if (key !== generation) {
      map.delete(key)
    }
  }
}

/**
 * Apply a poll sample to the per-generation baseline map and return the display view.
 * Returns null when there is no sample for this poll.
 */
export function advanceHostMetricsBaseline(
  previousByGeneration: Map<number, HostMetricSample>,
  generation: number,
  hostMetricSample: HostMetricSample | null,
): HostMetricsView | null {
  if (hostMetricSample == null) {
    return null
  }
  const previous = previousByGeneration.get(generation) ?? null
  const result = buildHostMetrics(previous, hostMetricSample)
  previousByGeneration.set(generation, result.sample)
  retainOnlyGeneration(previousByGeneration, generation)
  return result.view
}
