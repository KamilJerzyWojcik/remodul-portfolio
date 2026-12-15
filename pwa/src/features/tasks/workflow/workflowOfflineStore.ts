import { hasIndexedDbCapability, openPwaIndexedDb, PWA_INDEXED_DB_STORES } from '../../../shared/pwaIndexedDb'
import { createEmptyStartWorkSessionSnapshotV2, isStartWorkSessionSnapshotV2 } from './startWorkSession'
import type { StartWorkSessionSnapshotV2 } from './workflowTypes'

export {
  createIndexedDbDuringOfflineStore,
  createMemoryDuringOfflineStore,
  duringOfflineStore,
  type DuringOfflineStore,
} from './duringWorkflowOfflineStore'

export type StartWorkOfflineStore = {
  readSnapshot: (scopeKey: string) => Promise<StartWorkSessionSnapshotV2 | null>
  writeSnapshot: (scopeKey: string, snapshot: StartWorkSessionSnapshotV2) => Promise<void>
  deleteSnapshot: (scopeKey: string) => Promise<void>
  readBlob: (scopeKey: string, blobKey: string) => Promise<Blob | null>
  writeBlob: (scopeKey: string, blobKey: string, blob: Blob) => Promise<void>
  deleteBlob: (scopeKey: string, blobKey: string) => Promise<void>
  deleteScopeBlobs: (scopeKey: string) => Promise<void>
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

type IndexedDbStartWorkOfflineStoreOptions = {
  openDatabase?: () => Promise<IDBDatabase>
  fallbackStore?: StartWorkOfflineStore
}

type RuntimeSnapshotEntry = {
  snapshot: StartWorkSessionSnapshotV2 | null
  dirty: boolean
}

type RuntimeBlobEntry = {
  scopeKey: string
  blob: Blob | null
  dirty: boolean
}

function createSnapshotKey(scopeKey: string): string {
  return scopeKey
}

function createBlobKey(scopeKey: string, blobKey: string): string {
  return `${createSnapshotKey(scopeKey)}::${encodeURIComponent(blobKey)}`
}

function cloneSnapshot(snapshot: StartWorkSessionSnapshotV2): StartWorkSessionSnapshotV2 {
  return {
    version: 2,
    startIntent: snapshot.startIntent ? { ...snapshot.startIntent } : null,
    submitIntent: snapshot.submitIntent ? { ...snapshot.submitIntent } : null,
    entries: snapshot.entries.map((entry) => ({
      ...entry,
      tags: {
        mainTag: entry.tags.mainTag ? { ...entry.tags.mainTag } : null,
        additionalTags: entry.tags.additionalTags.map((tag) => ({ ...tag })),
      },
    })),
    editor: snapshot.editor ? { ...snapshot.editor } : null,
    sessionVersion: snapshot.sessionVersion,
    ...(snapshot.pendingMutations
      ? { pendingMutations: snapshot.pendingMutations.map((mutation) => ({ ...mutation, dependsOn: [...mutation.dependsOn] })) }
      : {}),
  }
}

async function readPersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<StoredSnapshotRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredSnapshotRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkSnapshots, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkSnapshots)
    const request = store.get(snapshotKey)

    request.onsuccess = () => resolve((request.result as StoredSnapshotRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB start-work snapshot'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

async function writePersistedSnapshotRecord(
  openDatabase: () => Promise<IDBDatabase>,
  snapshotKey: string,
  snapshot: StartWorkSessionSnapshotV2,
): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkSnapshots, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkSnapshots)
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
      reject(transaction.error ?? new Error('Unable to write IndexedDB start-work snapshot'))
    }
  })
}

async function deletePersistedSnapshotRecord(openDatabase: () => Promise<IDBDatabase>, snapshotKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkSnapshots, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkSnapshots).delete(snapshotKey)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB start-work snapshot'))
    }
  })
}

async function readPersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<StoredBlobRecord | null> {
  const database = await openDatabase()

  return await new Promise<StoredBlobRecord | null>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkBlobs, 'readonly')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkBlobs)
    const request = store.get(key)

    request.onsuccess = () => resolve((request.result as StoredBlobRecord | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Unable to read IndexedDB start-work blob'))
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
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkBlobs).put({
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
      reject(transaction.error ?? new Error('Unable to write IndexedDB start-work blob'))
    }
  })
}

async function deletePersistedBlobRecord(openDatabase: () => Promise<IDBDatabase>, key: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkBlobs, 'readwrite')
    transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkBlobs).delete(key)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB start-work blob'))
    }
  })
}

async function deletePersistedScopeBlobs(openDatabase: () => Promise<IDBDatabase>, scopeKey: string): Promise<void> {
  const database = await openDatabase()

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PWA_INDEXED_DB_STORES.startWorkBlobs, 'readwrite')
    const store = transaction.objectStore(PWA_INDEXED_DB_STORES.startWorkBlobs)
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
    request.onerror = () => reject(request.error ?? new Error('Unable to enumerate IndexedDB start-work blobs'))
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete IndexedDB start-work scope blobs'))
    }
  })
}

export function createIndexedDbStartWorkOfflineStore(
  options: IndexedDbStartWorkOfflineStoreOptions = {},
): StartWorkOfflineStore {
  const openDatabase = options.openDatabase ?? openPwaIndexedDb
  const fallbackStore = options.fallbackStore ?? createMemoryStartWorkOfflineStore()
  const persistentCapable = !!options.openDatabase || hasIndexedDbCapability()
  const runtimeSnapshots = new Map<string, RuntimeSnapshotEntry>()
  const runtimeBlobs = new Map<string, RuntimeBlobEntry>()

  if (!persistentCapable) {
    return fallbackStore
  }

  function setRuntimeSnapshot(key: string, snapshot: StartWorkSessionSnapshotV2 | null, dirty: boolean) {
    runtimeSnapshots.set(key, {
      snapshot: snapshot ? cloneSnapshot(snapshot) : null,
      dirty,
    })
  }

  function getRuntimeSnapshot(key: string): StartWorkSessionSnapshotV2 | null | undefined {
    const entry = runtimeSnapshots.get(key)
    if (!entry) {
      return undefined
    }

    return entry.snapshot ? cloneSnapshot(entry.snapshot) : null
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

  async function purgeLegacyScope(scopeKey: string) {
    const snapshotKey = createSnapshotKey(scopeKey)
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
      snapshot: createEmptyStartWorkSessionSnapshotV2(),
      dirty: false,
    })
  }

  return {
    async readSnapshot(scopeKey) {
      const snapshotKey = createSnapshotKey(scopeKey)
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

        if (!isStartWorkSessionSnapshotV2(record.snapshot)) {
          await purgeLegacyScope(scopeKey)
          return createEmptyStartWorkSessionSnapshotV2()
        }

        const snapshot = cloneSnapshot(record.snapshot)
        setRuntimeSnapshot(snapshotKey, snapshot, false)
        return snapshot
      } catch {
        return runtimeSnapshot ?? null
      }
    },
    async writeSnapshot(scopeKey, snapshot) {
      const snapshotKey = createSnapshotKey(scopeKey)
      const normalizedSnapshot = cloneSnapshot(snapshot)

      try {
        await writePersistedSnapshotRecord(openDatabase, snapshotKey, normalizedSnapshot)
        setRuntimeSnapshot(snapshotKey, normalizedSnapshot, false)
      } catch {
        setRuntimeSnapshot(snapshotKey, normalizedSnapshot, true)
      }
    },
    async deleteSnapshot(scopeKey) {
      const snapshotKey = createSnapshotKey(scopeKey)

      try {
        await deletePersistedSnapshotRecord(openDatabase, snapshotKey)
        setRuntimeSnapshot(snapshotKey, null, false)
      } catch {
        setRuntimeSnapshot(snapshotKey, null, true)
      }
    },
    async readBlob(scopeKey, blobKey) {
      const key = createBlobKey(scopeKey, blobKey)
      const runtimeBlob = getRuntimeBlob(key)
      if (runtimeBlobs.get(key)?.dirty) {
        return runtimeBlob ?? null
      }

      try {
        const record = await readPersistedBlobRecord(openDatabase, key)
        if (!record) {
          setRuntimeBlob(key, scopeKey, null, false)
          return null
        }

        setRuntimeBlob(key, record.scopeKey, record.blob, false)
        return record.blob
      } catch {
        return runtimeBlob ?? null
      }
    },
    async writeBlob(scopeKey, blobKey, blob) {
      const key = createBlobKey(scopeKey, blobKey)

      try {
        await writePersistedBlobRecord(openDatabase, key, scopeKey, blob)
        setRuntimeBlob(key, scopeKey, blob, false)
      } catch {
        setRuntimeBlob(key, scopeKey, blob, true)
      }
    },
    async deleteBlob(scopeKey, blobKey) {
      const key = createBlobKey(scopeKey, blobKey)

      try {
        await deletePersistedBlobRecord(openDatabase, key)
        setRuntimeBlob(key, scopeKey, null, false)
      } catch {
        setRuntimeBlob(key, scopeKey, null, true)
      }
    },
    async deleteScopeBlobs(scopeKey) {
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

export function createMemoryStartWorkOfflineStore(): StartWorkOfflineStore {
  const snapshots = new Map<string, StartWorkSessionSnapshotV2>()
  const blobs = new Map<string, { scopeKey: string; blob: Blob }>()

  return {
    async readSnapshot(scopeKey) {
      const snapshot = snapshots.get(createSnapshotKey(scopeKey))
      return snapshot ? cloneSnapshot(snapshot) : null
    },
    async writeSnapshot(scopeKey, snapshot) {
      snapshots.set(createSnapshotKey(scopeKey), cloneSnapshot(snapshot))
    },
    async deleteSnapshot(scopeKey) {
      snapshots.delete(createSnapshotKey(scopeKey))
    },
    async readBlob(scopeKey, blobKey) {
      return blobs.get(createBlobKey(scopeKey, blobKey))?.blob ?? null
    },
    async writeBlob(scopeKey, blobKey, blob) {
      blobs.set(createBlobKey(scopeKey, blobKey), { scopeKey, blob })
    },
    async deleteBlob(scopeKey, blobKey) {
      blobs.delete(createBlobKey(scopeKey, blobKey))
    },
    async deleteScopeBlobs(scopeKey) {
      for (const [key, entry] of [...blobs.entries()]) {
        if (entry.scopeKey === scopeKey) {
          blobs.delete(key)
        }
      }
    },
  }
}

export const startWorkOfflineStore = createIndexedDbStartWorkOfflineStore()
