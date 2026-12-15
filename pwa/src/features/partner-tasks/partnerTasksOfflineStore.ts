import { openPwaIndexedDb, PWA_INDEXED_DB_STORES } from '../../shared/pwaIndexedDb'
import { normalizePartnerTasksSnapshot, type PartnerTasksSnapshotShape } from './partnerTasksRuntimeModel'
import type { PartnerTaskBuckets, PartnerTaskDetails } from './partnerTaskTypes'

export type PartnerTasksSnapshot = {
  taskBuckets: PartnerTaskBuckets
  detailsByOrderId: Record<string, PartnerTaskDetails>
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId?: number | null
}

export type PartnerTasksOfflineStore = {
  readSnapshot: (ownerKey: string) => Promise<PartnerTasksSnapshot | null>
  writeSnapshot: (ownerKey: string, snapshot: PartnerTasksSnapshot) => Promise<void>
  canPersistOffline: () => Promise<boolean>
}

type StoredSnapshotRecord = {
  ownerKey: string
  snapshot: PartnerTasksSnapshotShape
}

type IndexedDbPartnerTasksOfflineStoreOptions = {
  openDatabase?: () => Promise<IDBDatabase>
  fallbackStore?: PartnerTasksOfflineStore
}

type PersistentStoreMode = { kind: 'persistent' }
type FallbackStoreMode = { kind: 'fallback'; store: PartnerTasksOfflineStore }
type StoreMode = PersistentStoreMode | FallbackStoreMode

function normalizeSnapshot(snapshot: PartnerTasksSnapshotShape): PartnerTasksSnapshot {
  return normalizePartnerTasksSnapshot(snapshot)
}

export function createIndexedDbPartnerTasksOfflineStore(
  options: IndexedDbPartnerTasksOfflineStoreOptions = {},
): PartnerTasksOfflineStore {
  const openDatabase = options.openDatabase ?? openPwaIndexedDb
  const fallbackStore = options.fallbackStore ?? createMemoryPartnerTasksOfflineStore()
  let storeModePromise: Promise<StoreMode> | null = null

  function activateFallbackStore(): FallbackStoreMode {
    const fallbackMode = {
      kind: 'fallback' as const,
      store: fallbackStore,
    }
    storeModePromise = Promise.resolve(fallbackMode)
    return fallbackMode
  }

  async function resolveStoreMode(): Promise<StoreMode> {
    if (!storeModePromise) {
      storeModePromise = (async () => {
        try {
          const database = await openDatabase()
          database.close()
          return { kind: 'persistent' as const }
        } catch {
          return activateFallbackStore()
        }
      })()
    }

    return await storeModePromise
  }

  return {
    async canPersistOffline() {
      const storeMode = await resolveStoreMode()
      return storeMode.kind === 'persistent'
    },
    async readSnapshot(ownerKey) {
      const storeMode = await resolveStoreMode()
      if (storeMode.kind === 'fallback') {
        return await storeMode.store.readSnapshot(ownerKey)
      }

      try {
        const database = await openDatabase()
        return await new Promise<PartnerTasksSnapshot | null>((resolve, reject) => {
          const transaction = database.transaction(PWA_INDEXED_DB_STORES.taskSnapshots, 'readonly')
          const store = transaction.objectStore(PWA_INDEXED_DB_STORES.taskSnapshots)
          const request = store.get(ownerKey)

          request.onsuccess = () => {
            const record = request.result as StoredSnapshotRecord | undefined
            resolve(record ? normalizeSnapshot(record.snapshot) : null)
          }
          request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB snapshot'))
          transaction.oncomplete = () => database.close()
        })
      } catch {
        const fallbackMode = activateFallbackStore()
        return await fallbackMode.store.readSnapshot(ownerKey)
      }
    },
    async writeSnapshot(ownerKey, snapshot) {
      const storeMode = await resolveStoreMode()
      if (storeMode.kind === 'fallback') {
        await storeMode.store.writeSnapshot(ownerKey, snapshot)
        return
      }

      try {
        const database = await openDatabase()
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction(PWA_INDEXED_DB_STORES.taskSnapshots, 'readwrite')
          const store = transaction.objectStore(PWA_INDEXED_DB_STORES.taskSnapshots)
          store.put({
            ownerKey,
            snapshot: normalizeSnapshot(snapshot),
          } satisfies StoredSnapshotRecord)

          transaction.oncomplete = () => {
            database.close()
            resolve()
          }
          transaction.onerror = () => reject(transaction.error ?? new Error('Unable to write IndexedDB snapshot'))
        })
      } catch {
        const fallbackMode = activateFallbackStore()
        await fallbackMode.store.writeSnapshot(ownerKey, snapshot)
      }
    },
  }
}

export function createMemoryPartnerTasksOfflineStore(): PartnerTasksOfflineStore {
  const snapshots = new Map<string, PartnerTasksSnapshot>()

  return {
    async canPersistOffline() {
      return false
    },
    async readSnapshot(ownerKey) {
      const snapshot = snapshots.get(ownerKey)
      return snapshot ? normalizeSnapshot(snapshot) : null
    },
    async writeSnapshot(ownerKey, snapshot) {
      snapshots.set(ownerKey, normalizeSnapshot(snapshot))
    },
  }
}

export const partnerTasksOfflineStore = createIndexedDbPartnerTasksOfflineStore()
