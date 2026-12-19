import { describe, expect, it } from 'vitest'
import type { MongoClientLike, MongoDbLike } from '../live-connection'
import diagnosticLinux from '../host-metrics/fixtures/diagnostic-data-linux.json'
import serverStatusProcess from '../host-metrics/fixtures/server-status-process.json'
import { fetchLiveOpsSnapshot } from './fetch-snapshot'

type CommandHandler = (command: Record<string, unknown>) => Promise<unknown>

function createFakeClient(handlers: {
  currentOpDocs?: unknown[]
  currentOpError?: unknown
  adminCommand?: CommandHandler
}): MongoClientLike {
  const adminCommand: CommandHandler =
    handlers.adminCommand ??
    (async function defaultAdminCommand(command) {
      if ('serverStatus' in command) {
        return serverStatusProcess
      }
      if ('top' in command) {
        return { totals: {} }
      }
      if ('getDiagnosticData' in command) {
        return diagnosticLinux
      }
      throw new Error(`unexpected admin command ${JSON.stringify(command)}`)
    })

  return {
    async connect() {},
    async close() {},
    db(dbName = 'test') {
      const fakeDb: MongoDbLike & { name: string } = {
        name: dbName,
        admin() {
          return {
            command: adminCommand,
          }
        },
        async command() {
          throw new Error('unexpected db command')
        },
        aggregate() {
          return {
            async toArray() {
              if (handlers.currentOpError != null) {
                throw handlers.currentOpError
              }
              return handlers.currentOpDocs ?? []
            },
          }
        },
        collection() {
          return {
            find() {
              return {
                sort() {
                  return this
                },
                limit() {
                  return this
                },
                async toArray() {
                  return []
                },
              }
            },
            async indexes() {
              return []
            },
            aggregate() {
              return {
                async toArray() {
                  return []
                },
              }
            },
          }
        },
      }
      return fakeDb
    },
  }
}

describe('fetchLiveOpsSnapshot host metrics', () => {
  it('merges diagnostic + serverStatus into a host metric sample', async () => {
    const { snapshot, hostMetricSample } = await fetchLiveOpsSnapshot(createFakeClient({}))
    expect(snapshot.errors.hostMetrics).toBeNull()
    expect(hostMetricSample).not.toBeNull()
    expect(hostMetricSample?.hostCpu?.userMs).toBe(1535740)
    expect(hostMetricSample?.hostMemory?.memTotalKb).toBe(16146648)
    expect(hostMetricSample?.processCpu?.userTimeUs).toBe(7709521)
    expect(hostMetricSample?.processMem?.residentMb).toBe(185)
  })

  it('keeps process metrics and surfaces clusterMonitor permission when diagnostic fails', async () => {
    const { snapshot, hostMetricSample } = await fetchLiveOpsSnapshot(
      createFakeClient({
        adminCommand: async function adminCommand(command) {
          if ('serverStatus' in command) {
            return serverStatusProcess
          }
          if ('top' in command) {
            return { totals: {} }
          }
          if ('getDiagnosticData' in command) {
            throw { code: 13, codeName: 'Unauthorized' }
          }
          throw new Error(`unexpected admin command ${JSON.stringify(command)}`)
        },
      }),
    )

    expect(snapshot.errors.hostMetrics).toEqual({
      kind: 'permission',
      message: 'insufficient permissions (needs clusterMonitor)',
    })
    expect(hostMetricSample?.hostCpu).toBeNull()
    expect(hostMetricSample?.hostMemory).toBeNull()
    expect(hostMetricSample?.processCpu?.uptimeMillis).toBe(1892322)
    expect(hostMetricSample?.processMem?.residentMb).toBe(185)
  })

  it('returns null host sample when diagnostic and serverStatus both fail', async () => {
    const { snapshot, hostMetricSample } = await fetchLiveOpsSnapshot(
      createFakeClient({
        adminCommand: async function adminCommand(command) {
          if ('top' in command) {
            return { totals: {} }
          }
          throw { code: 13, codeName: 'Unauthorized' }
        },
      }),
    )

    expect(snapshot.errors.hostMetrics?.kind).toBe('permission')
    expect(snapshot.errors.serverStatus?.kind).toBe('permission')
    expect(hostMetricSample).toBeNull()
  })
})
