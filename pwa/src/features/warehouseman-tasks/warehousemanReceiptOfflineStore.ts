import { hasIndexedDbCapability, openPwaIndexedDb, PWA_INDEXED_DB_STORES } from '../../shared/pwaIndexedDb'
import {
  cloneWarehousemanReceiptSnapshot,
  createEmptyWarehousemanReceiptSnapshot,
  isWarehousemanReceiptSnapshot,
  type WarehousemanReceiptSnapshot,
} from './warehousemanReceiptDraft'

export type WarehousemanReceiptOfflineStore = {
  readSnapshot: (ownerKey: string, orderId: string) => Promise<WarehousemanReceiptSnapshot | null>
  writeSnapshot: (ownerKey: string, orderId: string, snapshot: WarehousemanReceiptSnapshot) => Promise<void>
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

type IndexedDbWarehousemanReceiptOfflineStoreOptions = {
  openDatabase?: () => Promise<IDBDatabase>
  fallbackStore?: WarehousemanReceiptOfflineStore
}

type RuntimeSnapshotEntry = {
  snapshot: WarehousemanReceiptSnapshot | null
  dirty: boolean
}

type RuntimeBlobEntry = {
  scopeKey: string
  blob: Blob | null
  dirty: boolean
}

function createScopeKey(ownerKey: string, orderId: string): string {
  return `${ownerKey}::${encodeURIComponent(orderId)}`
}

function createSnapshotKey(ownerKey: string, orderId: string): string {
  return createScopeKey(ownerKey, orderId)
}

function createBlobKey(ownerKey: string, orderId: string, blobKey: string): string {
  return `${createScopeKey(ownerKey, orderId)}::${encodeURIComponent(blobKey)}`
}

async function readPersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<StoredSnapshotRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredSnapshotRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots)
    const request = store.get(snapshotKey)

    request.onsuccess = () => resolve((request.result as StoredSnapshotRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB warehouseman receipt snapshot'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

async function writePersistedSnapshotRecord(
  openDatabase: () => Promise<IDBDatabase>,
  snapshotKey: string,
  snapshot: WarehousemanReceiptSnapshot,
): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots)
    store.put({ key: snapshotKey, snapshot } satisfies StoredSnapshotRecord)

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to write IndexedDB warehouseman receipt snapshot'))
    }
  })
}

async function deletePersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots).delete(snapshotKey)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB warehouseman receipt snapshot'))
    }
  })
}

async function readPersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<StoredBlobRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredBlobRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs)
    const request = store.get(key)

    request.onsuccess = () => resolve((request.result as StoredBlobRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB warehouseman receipt blob'))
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
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs).put({ key, scopeKey, blob } satisfies StoredBlobRecord)

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to write IndexedDB warehouseman receipt blob'))
    }
  })
}

async function deletePersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs).delete(key)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB warehouseman receipt blob'))
    }
  })
}

async function deletePersistedScopeBlobs(openDatabase: () => Promise<IDBDatabase>, scopeKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs)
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
    request.onerror = () => reject(request.error ?? new Error('Unable to enumerate IndexedDB warehouseman receipt blobs'))
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB warehouseman receipt scope blobs'))
    }
  })
}

export function createIndexedDbWarehousemanReceiptOfflineStore(
  options: IndexedDbWarehousemanReceiptOfflineStoreOptions = {},
): WarehousemanReceiptOfflineStore {
  const openDatabase = options.openDatabase ?? openPwaIndexedDb
  const fallbackStore = options.fallbackStore ?? createMemoryWarehousemanReceiptOfflineStore()
  const persistentCapable = !!options.openDatabase || hasIndexedDbCapability()
  const runtimeSnapshots = new Map<string, RuntimeSnapshotEntry>()
  const runtimeBlobs = new Map<string, RuntimeBlobEntry>()

  if (!persistentCapable) {
    return fallbackStore
  }

  function setRuntimeSnapshot(key: string, snapshot: WarehousemanReceiptSnapshot | null, dirty: boolean) {
    runtimeSnapshots.set(key, {
      snapshot: snapshot ? cloneWarehousemanReceiptSnapshot(snapshot) : null,
      dirty,
    })
  }

  function getRuntimeSnapshot(key: string): WarehousemanReceiptSnapshot | null | undefined {
    const entry = runtimeSnapshots.get(key)
    if (!entry) {
      return undefined
    }

    return entry.snapshot ? cloneWarehousemanReceiptSnapshot(entry.snapshot) : null
  }

  function setRuntimeBlob(key: string, scopeKey: string, blob: Blob | null, dirty: boolean) {
    runtimeBlobs.set(key, { scopeKey, blob, dirty })
  }

  function getRuntimeBlob(key: string): Blob | null | undefined {
    return runtimeBlobs.get(key)?.blob
  }

  async function purgeLegacyScope(ownerKey: string, orderId: string) {
    const snapshotKey = createSnapshotKey(ownerKey, orderId)
    const scopeKey = createScopeKey(ownerKey, orderId)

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
      snapshot: createEmptyWarehousemanReceiptSnapshot(),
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

        if (!isWarehousemanReceiptSnapshot(record.snapshot)) {
          await purgeLegacyScope(ownerKey, orderId)
          return createEmptyWarehousemanReceiptSnapshot()
        }

        const snapshot = cloneWarehousemanReceiptSnapshot(record.snapshot)
        setRuntimeSnapshot(snapshotKey, snapshot, false)
        return snapshot
      } catch {
        return runtimeSnapshot ?? null
      }
    },
    async writeSnapshot(ownerKey, orderId, snapshot) {
      const snapshotKey = createSnapshotKey(ownerKey, orderId)
      const normalizedSnapshot = cloneWarehousemanReceiptSnapshot(snapshot)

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
          setRuntimeBlob(key, createScopeKey(ownerKey, orderId), null, false)
          return null
        }

        setRuntimeBlob(key, record.scopeKey, record.blob, false)
        return record.blob
      } catch {
        return runtimeBlob ?? null
      }
    },
    async writeBlob(ownerKey, orderId, blobKey, blob) {
      const scopeKey = createScopeKey(ownerKey, orderId)
      const key = createBlobKey(ownerKey, orderId, blobKey)

      try {
        await writePersistedBlobRecord(openDatabase, key, scopeKey, blob)
        setRuntimeBlob(key, scopeKey, blob, false)
      } catch {
        setRuntimeBlob(key, scopeKey, blob, true)
      }
    },
    async deleteBlob(ownerKey, orderId, blobKey) {
      const scopeKey = createScopeKey(ownerKey, orderId)
      const key = createBlobKey(ownerKey, orderId, blobKey)

      try {
        await deletePersistedBlobRecord(openDatabase, key)
        setRuntimeBlob(key, scopeKey, null, false)
      } catch {
        setRuntimeBlob(key, scopeKey, null, true)
      }
    },
    async deleteScopeBlobs(ownerKey, orderId) {
      const scopeKey = createScopeKey(ownerKey, orderId)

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

export function createMemoryWarehousemanReceiptOfflineStore(): WarehousemanReceiptOfflineStore {
  const snapshots = new Map<string, WarehousemanReceiptSnapshot>()
  const blobs = new Map<string, Blob>()

  return {
    async readSnapshot(ownerKey, orderId) {
      const snapshot = snapshots.get(createSnapshotKey(ownerKey, orderId))
      return snapshot ? cloneWarehousemanReceiptSnapshot(snapshot) : null
    },
    async writeSnapshot(ownerKey, orderId, snapshot) {
      snapshots.set(createSnapshotKey(ownerKey, orderId), cloneWarehousemanReceiptSnapshot(snapshot))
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

export const warehousemanReceiptOfflineStore = createIndexedDbWarehousemanReceiptOfflineStore()
