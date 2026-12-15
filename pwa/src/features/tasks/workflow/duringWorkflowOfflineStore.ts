import { hasIndexedDbCapability, openPwaIndexedDb, PWA_INDEXED_DB_STORES } from '../../../shared/pwaIndexedDb'
import { buildStartWorkSessionScope } from './workflowOwnerScope'
import {
  cloneDuringWorkflowSnapshot,
  createEmptyDuringWorkflowSnapshotV2,
  isDuringWorkflowSnapshot,
} from './duringWorkflowSnapshot'
import type { DuringWorkflowSnapshot } from './duringWorkflowTypes'

export type DuringOfflineStore = {
  readSnapshot: (ownerKey: string, orderId: string) => Promise<DuringWorkflowSnapshot | null>
  writeSnapshot: (ownerKey: string, orderId: string, snapshot: DuringWorkflowSnapshot) => Promise<void>
  deleteSnapshot: (ownerKey: string, orderId: string) => Promise<void>
  readBlob: (ownerKey: string, orderId: string, blobKey: string) => Promise<Blob | null>
  writeBlob: (ownerKey: string, orderId: string, blobKey: string, blob: Blob) => Promise<void>
  deleteBlob: (ownerKey: string, orderId: string, blobKey: string) => Promise<void>
  deleteScopeBlobs: (ownerKey: string, orderId: string) => Promise<void>
}

type StoredSnapshotRecord = {
  key: string
  snapshot: unknown
}

type StoredBlobRecord = {
  key: string
  scopeKey: string
  blob: Blob
}

type IndexedDbDuringOfflineStoreOptions = {
  openDatabase?: () => Promise<IDBDatabase>
  fallbackStore?: DuringOfflineStore
}

type RuntimeSnapshotEntry = {
  snapshot: DuringWorkflowSnapshot | null
  dirty: boolean
}

type RuntimeBlobEntry = {
  scopeKey: string
  blob: Blob | null
  dirty: boolean
}

function createSnapshotKey(ownerKey: string, orderId: string): string {
  return `${ownerKey}::${encodeURIComponent(orderId)}`
}

function createBlobKey(ownerKey: string, orderId: string, blobKey: string): string {
  return `${createSnapshotKey(ownerKey, orderId)}::${encodeURIComponent(blobKey)}`
}

async function readPersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<StoredSnapshotRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredSnapshotRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringSnapshots, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.duringSnapshots)
    const request = store.get(snapshotKey)

    request.onsuccess = () => resolve((request.result as StoredSnapshotRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB during snapshot'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

async function writePersistedSnapshotRecord(
  openDatabase: () => Promise<IDBDatabase>,
  snapshotKey: string,
  snapshot: DuringWorkflowSnapshot,
): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringSnapshots, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.duringSnapshots)
    store.put({
      key: snapshotKey,
      snapshot,
    } satisfies StoredSnapshotRecord)

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to write IndexedDB during snapshot'))
    }
  })
}

async function deletePersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringSnapshots, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.duringSnapshots).delete(snapshotKey)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB during snapshot'))
    }
  })
}

async function readPersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<StoredBlobRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredBlobRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringBlobs, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.duringBlobs)
    const request = store.get(key)

    request.onsuccess = () => resolve((request.result as StoredBlobRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB during blob'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

async function writePersistedBlobRecord(
  openDatabase: () => Promise<IDBDatabase>,
  key: string,
  scopeKey: string,
  blob: Blob,
): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.duringBlobs).put({
      key,
      scopeKey,
      blob,
    } satisfies StoredBlobRecord)

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to write IndexedDB during blob'))
    }
  })
}

async function deletePersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.duringBlobs).delete(key)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB during blob'))
    }
  })
}

async function deletePersistedScopeBlobs(openDatabase: () => Promise<IDBDatabase>, scopeKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.duringBlobs, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.duringBlobs)
    const index = store.index('scopeKey')
    const request = index.openCursor(IDBKeyRange.only(scopeKey))

    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        return
      }

      cursor.delete()
      cursor.continue()
    }
    request.onerror = () => reject(request.error ?? new Error('Unable to enumerate IndexedDB during blobs'))
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB during scope blobs'))
    }
  })
}

export function createIndexedDbDuringOfflineStore(
  options: IndexedDbDuringOfflineStoreOptions = {},
): DuringOfflineStore {
  const openDatabase = options.openDatabase ?? openPwaIndexedDb
  const fallbackStore = options.fallbackStore ?? createMemoryDuringOfflineStore()
  const persistentCapable = !!options.openDatabase || hasIndexedDbCapability()
  const runtimeSnapshots = new Map<string, RuntimeSnapshotEntry>()
  const runtimeBlobs = new Map<string, RuntimeBlobEntry>()

  if (!persistentCapable) {
    return fallbackStore
  }

  function setRuntimeSnapshot(key: string, snapshot: DuringWorkflowSnapshot | null, dirty: boolean) {
    runtimeSnapshots.set(key, {
      snapshot: snapshot ? cloneDuringWorkflowSnapshot(snapshot) : null,
      dirty,
    })
  }

  function getRuntimeSnapshot(key: string): DuringWorkflowSnapshot | null | undefined {
    const entry = runtimeSnapshots.get(key)
    if (!entry) {
      return undefined
    }

    return entry.snapshot ? cloneDuringWorkflowSnapshot(entry.snapshot) : null
  }

  function setRuntimeBlob(key: string, scopeKey: string, blob: Blob | null, dirty: boolean) {
    runtimeBlobs.set(key, {
      scopeKey,
      blob,
      dirty,
    })
  }

  function getRuntimeBlob(key: string): Blob | null | undefined {
    return runtimeBlobs.get(key)?.blob
  }

  async function purgeLegacyScope(ownerKey: string, orderId: string) {
    const snapshotKey = createSnapshotKey(ownerKey, orderId)
    const scopeKey = buildStartWorkSessionScope(ownerKey, orderId)

    try {
      await deletePersistedSnapshotRecord(openDatabase, snapshotKey)
    } catch {
      setRuntimeSnapshot(snapshotKey, null, true)
    }

    try {
      await deletePersistedScopeBlobs(openDatabase, scopeKey)
    } catch {
      for (const [key, blobEntry] of runtimeBlobs.entries()) {
        if (blobEntry.scopeKey === scopeKey) {
          runtimeBlobs.delete(key)
        }
      }
    }

    runtimeSnapshots.set(snapshotKey, {
      snapshot: createEmptyDuringWorkflowSnapshotV2(),
      dirty: false,
    })
  }

  return {
    async readSnapshot(ownerKey, orderId) {
      const snapshotKey = createSnapshotKey(ownerKey, orderId)
      const runtimeSnapshot = getRuntimeSnapshot(snapshotKey)
      if (runtimeSnapshots.get(snapshotKey)?.dirty) {
        return runtimeSnapshot ?? null
      }

      try {
        const record = await readPersistedSnapshotRecord(openDatabase, snapshotKey)
        if (!record) {
          setRuntimeSnapshot(snapshotKey, null, false)
          return null
        }

        if (!isDuringWorkflowSnapshot(record.snapshot)) {
          await purgeLegacyScope(ownerKey, orderId)
          return createEmptyDuringWorkflowSnapshotV2()
        }

        const snapshot = cloneDuringWorkflowSnapshot(record.snapshot)
        setRuntimeSnapshot(snapshotKey, snapshot, false)
        return snapshot
      } catch {
        return runtimeSnapshot ?? null
      }
    },
    async writeSnapshot(ownerKey, orderId, snapshot) {
      const snapshotKey = createSnapshotKey(ownerKey, orderId)
      const normalizedSnapshot = cloneDuringWorkflowSnapshot(snapshot)

      try {
        await writePersistedSnapshotRecord(openDatabase, snapshotKey, normalizedSnapshot)
        setRuntimeSnapshot(snapshotKey, normalizedSnapshot, false)
      } catch {
        setRuntimeSnapshot(snapshotKey, normalizedSnapshot, true)
      }
    },
    async deleteSnapshot(ownerKey, orderId) {
      const snapshotKey = createSnapshotKey(ownerKey, orderId)

      try {
        await deletePersistedSnapshotRecord(openDatabase, snapshotKey)
        setRuntimeSnapshot(snapshotKey, null, false)
      } catch {
        setRuntimeSnapshot(snapshotKey, null, true)
      }
    },
    async readBlob(ownerKey, orderId, blobKey) {
      const key = createBlobKey(ownerKey, orderId, blobKey)
      const runtimeBlob = getRuntimeBlob(key)
      if (runtimeBlobs.get(key)?.dirty) {
        return runtimeBlob ?? null
      }

      try {
        const record = await readPersistedBlobRecord(openDatabase, key)
        if (!record) {
          setRuntimeBlob(key, buildStartWorkSessionScope(ownerKey, orderId), null, false)
          return null
        }

        setRuntimeBlob(key, record.scopeKey, record.blob, false)
        return record.blob
      } catch {
        return runtimeBlob ?? null
      }
    },
    async writeBlob(ownerKey, orderId, blobKey, blob) {
      const scopeKey = buildStartWorkSessionScope(ownerKey, orderId)
      const key = createBlobKey(ownerKey, orderId, blobKey)

      try {
        await writePersistedBlobRecord(openDatabase, key, scopeKey, blob)
        setRuntimeBlob(key, scopeKey, blob, false)
      } catch {
        setRuntimeBlob(key, scopeKey, blob, true)
      }
    },
    async deleteBlob(ownerKey, orderId, blobKey) {
      const scopeKey = buildStartWorkSessionScope(ownerKey, orderId)
      const key = createBlobKey(ownerKey, orderId, blobKey)

      try {
        await deletePersistedBlobRecord(openDatabase, key)
        setRuntimeBlob(key, scopeKey, null, false)
      } catch {
        setRuntimeBlob(key, scopeKey, null, true)
      }
    },
    async deleteScopeBlobs(ownerKey, orderId) {
      const scopeKey = buildStartWorkSessionScope(ownerKey, orderId)

      try {
        await deletePersistedScopeBlobs(openDatabase, scopeKey)
      } catch {
        for (const [key, entry] of runtimeBlobs.entries()) {
          if (entry.scopeKey === scopeKey) {
            runtimeBlobs.delete(key)
          }
        }
        return
      }

      for (const [key, entry] of runtimeBlobs.entries()) {
        if (entry.scopeKey === scopeKey) {
          runtimeBlobs.delete(key)
        }
      }
    },
  }
}

export function createMemoryDuringOfflineStore(): DuringOfflineStore {
  const snapshots = new Map<string, DuringWorkflowSnapshot>()
  const blobs = new Map<string, Blob>()

  return {
    async readSnapshot(ownerKey, orderId) {
      const snapshot = snapshots.get(createSnapshotKey(ownerKey, orderId))
      return snapshot ? cloneDuringWorkflowSnapshot(snapshot) : null
    },
    async writeSnapshot(ownerKey, orderId, snapshot) {
      snapshots.set(createSnapshotKey(ownerKey, orderId), cloneDuringWorkflowSnapshot(snapshot))
    },
    async deleteSnapshot(ownerKey, orderId) {
      snapshots.delete(createSnapshotKey(ownerKey, orderId))
    },
    async readBlob(ownerKey, orderId, blobKey) {
      return blobs.get(createBlobKey(ownerKey, orderId, blobKey)) ?? null
    },
    async writeBlob(ownerKey, orderId, blobKey, blob) {
      blobs.set(createBlobKey(ownerKey, orderId, blobKey), blob)
    },
    async deleteBlob(ownerKey, orderId, blobKey) {
      blobs.delete(createBlobKey(ownerKey, orderId, blobKey))
    },
    async deleteScopeBlobs(ownerKey, orderId) {
      const scopeKey = createSnapshotKey(ownerKey, orderId)
      for (const key of [...blobs.keys()]) {
        if (key.startsWith(`${scopeKey}::`)) {
          blobs.delete(key)
        }
      }
    },
  }
}

export const duringOfflineStore = createIndexedDbDuringOfflineStore()
