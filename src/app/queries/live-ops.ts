import { useQuery } from '@tanstack/react-query'
import { buildHostMetrics, type HostMetricSample } from '../../host-metrics'
import {
  buildCollectionTopRows,
  fetchLiveOpsSnapshot,
  type LiveOpsSnapshot,
  type TopSample,
} from '../../live-ops'
import { liveConnectionManager } from '../../live-connection'
import { useLiveConnection } from '../stores/live-connection'
import { useSession } from '../stores/session'

const liveOpsKeys = {
  all: ['live-ops'] as const,
  snapshot: (connectionId: string | null, generation: number) =>
    [...liveOpsKeys.all, 'snapshot', connectionId, generation] as const,
}

const previousTopByGeneration = new Map<number, TopSample>()
const previousHostSampleByGeneration = new Map<number, HostMetricSample>()

function emptyLiveOpsSnapshot(): LiveOpsSnapshot {
  return {
    ops: [],
    ownOpsOnly: false,
    lockNote: '',
    lockWaits: [],
    connections: null,
    queuedOps: null,
    collectionTop: [],
    collectionTopBaselinePending: true,
    hostMetrics: null,
    errors: {
      currentOp: null,
      serverStatus: null,
      top: null,
      hostMetrics: null,
    },
  }
}

export function useLiveOpsSnapshot(enabled: boolean) {
  const connectionId = useLiveConnection((s) => s.connectionId)
  const generation = useLiveConnection((s) => s.generation)
  const liveStatus = useLiveConnection((s) => s.status)
  const activeTab = useSession((s) => s.activeTab)

  const pollingEnabled =
    enabled && liveStatus === 'connected' && activeTab === 'live-ops' && connectionId != null

  return useQuery({
    queryKey: liveOpsKeys.snapshot(connectionId, generation),
    enabled: pollingEnabled,
    refetchInterval: 1000,
    refetchIntervalInBackground: false,
    staleTime: 0,
    queryFn: async function fetchLiveOpsQuery(): Promise<LiveOpsSnapshot> {
      const snapshotBefore = liveConnectionManager.getSnapshot()
      const generationAtStart = snapshotBefore.generation
      const client = liveConnectionManager.getActiveClient()
      if (client == null || snapshotBefore.status !== 'connected') {
        throw new Error('Not connected')
      }

      const { snapshot, topSample, hostMetricSample } = await fetchLiveOpsSnapshot(client)

      const snapshotAfter = liveConnectionManager.getSnapshot()
      if (
        snapshotAfter.generation !== generationAtStart ||
        snapshotAfter.status !== 'connected' ||
        liveConnectionManager.getActiveClient() == null
      ) {
        return emptyLiveOpsSnapshot()
      }

      let collectionTop = snapshot.collectionTop
      let collectionTopBaselinePending = true
      if (topSample != null && snapshot.errors.top == null) {
        const previous = previousTopByGeneration.get(generationAtStart) ?? null
        const topResult = buildCollectionTopRows(previous, topSample)
        collectionTop = topResult.rows
        collectionTopBaselinePending = topResult.isBaseline
        previousTopByGeneration.set(generationAtStart, topResult.sample)
        for (const key of previousTopByGeneration.keys()) {
          if (key !== generationAtStart) {
            previousTopByGeneration.delete(key)
          }
        }
      }

      let hostMetrics = snapshot.hostMetrics
      if (hostMetricSample != null) {
        const previousHost = previousHostSampleByGeneration.get(generationAtStart) ?? null
        const hostResult = buildHostMetrics(previousHost, hostMetricSample)
        hostMetrics = hostResult.view
        previousHostSampleByGeneration.set(generationAtStart, hostResult.sample)
        for (const key of previousHostSampleByGeneration.keys()) {
          if (key !== generationAtStart) {
            previousHostSampleByGeneration.delete(key)
          }
        }
      }

      return {
        ...snapshot,
        collectionTop,
        collectionTopBaselinePending,
        hostMetrics,
      }
    },
  })
}
