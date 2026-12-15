import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'
import {
  buildAfterWorkSessionScope,
  buildStartWorkSessionScope,
  buildStartWorkOwnerKey,
} from './workflowOwnerScope'
import type { PwaAuthSession } from '../../auth/authTypes'
import {
  createIndexedDbDuringOfflineStore,
  createIndexedDbStartWorkOfflineStore,
  createMemoryDuringOfflineStore,
  createMemoryStartWorkOfflineStore,
} from './workflowOfflineStore'

function createRequest<T>(getResult: () => T) {
  const request: {
    result: T
    error: unknown
    onsuccess: null | (() => void)
    onerror: null | (() => void)
  } = {
    result: undefined as T,
    error: null,
    onsuccess: null,
    onerror: null,
  }

  queueMicrotask(() => {
    request.result = getResult()
    request.onsuccess?.()
  })

  return request
}

function createFakeIndexedDbHarness() {
  const snapshots = new Map<string, unknown>()
  const blobs = new Map<string, { scopeKey: string; blob: Blob }>()
  const duringSnapshots = new Map<string, unknown>()
  const duringBlobs = new Map<string, { scopeKey: string; blob: Blob }>()

  function objectStore(name: string) {
    if (name === 'startWorkSnapshots') {
      return {
        get: (key: string) => createRequest(() => (snapshots.has(key) ? { key, snapshot: snapshots.get(key) } : undefined)),
        put: (record: { key: string; snapshot: unknown }) => {
          snapshots.set(record.key, record.snapshot)
        },
        delete: (key: string) => {
          snapshots.delete(key)
        },
      }
    }

    if (name === 'duringSnapshots') {
      return {
        get: (key: string) => createRequest(() => (duringSnapshots.has(key) ? { key, snapshot: duringSnapshots.get(key) } : undefined)),
        put: (record: { key: string; snapshot: unknown }) => {
          duringSnapshots.set(record.key, record.snapshot)
        },
        delete: (key: string) => {
          duringSnapshots.delete(key)
        },
      }
    }

    if (name === 'duringBlobs') {
      return {
        get: (key: string) => createRequest(() => {
          const entry = duringBlobs.get(key)
          return entry ? { key, scopeKey: entry.scopeKey, blob: entry.blob } : undefined
        }),
        put: (record: { key: string; scopeKey: string; blob: Blob }) => {
          duringBlobs.set(record.key, { scopeKey: record.scopeKey, blob: record.blob })
        },
        delete: (key: string) => {
          duringBlobs.delete(key)
        },
        index: () => ({
          openCursor: (range: { value: string }) => {
            const matchingKeys = [...duringBlobs.entries()]
              .filter(([, entry]) => entry.scopeKey === range.value)
              .map(([key]) => key)
            let index = 0

            const request: {
              result: { delete: () => void; continue: () => void } | null
              error: unknown
              onsuccess: null | (() => void)
              onerror: null | (() => void)
            } = {
              result: null,
              error: null,
              onsuccess: null,
              onerror: null,
            }

            const emit = () => {
              const key = matchingKeys[index]
              request.result = key
                ? {
                    delete: () => {
                      duringBlobs.delete(key)
                    },
                    continue: () => {
                      index += 1
                      queueMicrotask(emit)
                    },
                  }
                : null
              request.onsuccess?.()
            }

            queueMicrotask(emit)
            return request
          },
        }),
      }
    }

    return {
      get: (key: string) => createRequest(() => {
        const entry = blobs.get(key)
        return entry ? { key, scopeKey: entry.scopeKey, blob: entry.blob } : undefined
      }),
      put: (record: { key: string; scopeKey: string; blob: Blob }) => {
        blobs.set(record.key, { scopeKey: record.scopeKey, blob: record.blob })
      },
      delete: (key: string) => {
        blobs.delete(key)
      },
      index: () => ({
        openCursor: (range: { value: string }) => {
          const matchingKeys = [...blobs.entries()]
            .filter(([, entry]) => entry.scopeKey === range.value)
            .map(([key]) => key)
          let index = 0

          const request: {
            result: { delete: () => void; continue: () => void } | null
            error: unknown
            onsuccess: null | (() => void)
            onerror: null | (() => void)
          } = {
            result: null,
            error: null,
            onsuccess: null,
            onerror: null,
          }

          const emit = () => {
            const key = matchingKeys[index]
            request.result = key
              ? {
                  delete: () => {
                    blobs.delete(key)
                  },
                  continue: () => {
                    index += 1
                    queueMicrotask(emit)
                  },
                }
              : null
            request.onsuccess?.()
          }

          queueMicrotask(emit)
          return request
        },
      }),
    }
  }

  return {
    seedSnapshot(key: string, snapshot: unknown) {
      snapshots.set(key, snapshot)
    },
    seedBlob(key: string, scopeKey: string, blob: Blob) {
      blobs.set(key, { scopeKey, blob })
    },
    seedDuringSnapshot(key: string, snapshot: unknown) {
      duringSnapshots.set(key, snapshot)
    },
    seedDuringBlob(key: string, scopeKey: string, blob: Blob) {
      duringBlobs.set(key, { scopeKey, blob })
    },
    async openDatabase() {
      return {
        transaction(storeNames: string | string[], mode: 'readonly' | 'readwrite') {
          void storeNames
          void mode
          const transaction: {
            objectStore: (name: string) => ReturnType<typeof objectStore>
            oncomplete: null | (() => void)
            onerror: null | (() => void)
            error: unknown
          } = {
            objectStore,
            oncomplete: null,
            onerror: null,
            error: null,
          }
          queueMicrotask(() => transaction.oncomplete?.())
          return transaction
        },
        close() {},
      } as unknown as IDBDatabase
    },
  }
}

beforeEach(() => {
  vi.stubGlobal('IDBKeyRange', {
    only: (value: string) => ({ value }),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('workflowOfflineStore', () => {
  test('roundtrips snapshot metadata and blobs in memory mode by workflow scope', async () => {
    const store = createMemoryStartWorkOfflineStore()
    const ownerKey = buildStartWorkOwnerKey({ accountId: 'owner-1', tenantAccountId: 'tenant-1' } as PwaAuthSession)
    const scopeKey = buildStartWorkSessionScope(ownerKey!, 'order-1')
    const snapshot = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      entries: [{
        entryId: 'slot:worksite',
        kind: 'required' as const,
        slotId: 'worksite' as const,
        clientMediaId: 'start-work-worksite-local-1',
        remoteMediaId: null,
        replaceTargetMediaId: null,
        blobKey: 'blob-1',
        tags: { mainTag: null, additionalTags: [] },
        syncAction: 'create' as const,
        syncState: 'local_ready' as const,
        entryRevision: 1,
        lastError: null,
      }],
    }

    await store.writeSnapshot(scopeKey, snapshot)
    await store.writeBlob(scopeKey, 'blob-1', new Blob(['image'], { type: 'image/jpeg' }))

    await expect(store.readSnapshot(scopeKey)).resolves.toEqual(snapshot)
    await expect(store.readBlob(scopeKey, 'blob-1')).resolves.toBeInstanceOf(Blob)
  })

  test('keeps before and after snapshots and blobs isolated for the same order', async () => {
    const store = createMemoryStartWorkOfflineStore()
    const ownerKey = buildStartWorkOwnerKey({ accountId: 'owner-1', tenantAccountId: 'tenant-1' } as PwaAuthSession)
    const beforeScopeKey = buildStartWorkSessionScope(ownerKey!, 'order-1')
    const afterScopeKey = buildAfterWorkSessionScope(ownerKey!, 'order-1')
    const beforeSnapshot = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      entries: [{
        entryId: 'slot:worksite',
        kind: 'required' as const,
        slotId: 'worksite' as const,
        clientMediaId: 'before-local-1',
        remoteMediaId: null,
        replaceTargetMediaId: null,
        blobKey: 'shared-blob',
        tags: { mainTag: null, additionalTags: [] },
        syncAction: 'create' as const,
        syncState: 'local_ready' as const,
        entryRevision: 1,
        lastError: null,
      }],
    }
    const afterSnapshot = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      entries: [{
        entryId: 'slot:room-after-demolition',
        kind: 'required' as const,
        slotId: 'room-after-demolition' as const,
        clientMediaId: 'after-local-1',
        remoteMediaId: null,
        replaceTargetMediaId: null,
        blobKey: 'shared-blob',
        tags: { mainTag: null, additionalTags: [] },
        syncAction: 'create' as const,
        syncState: 'local_ready' as const,
        entryRevision: 1,
        lastError: null,
      }],
    }

    await store.writeSnapshot(beforeScopeKey, beforeSnapshot)
    await store.writeSnapshot(afterScopeKey, afterSnapshot)
    await store.writeBlob(beforeScopeKey, 'shared-blob', new Blob(['before'], { type: 'image/jpeg' }))
    await store.writeBlob(afterScopeKey, 'shared-blob', new Blob(['after'], { type: 'image/jpeg' }))

    await expect(store.readSnapshot(beforeScopeKey)).resolves.toEqual(beforeSnapshot)
    await expect(store.readSnapshot(afterScopeKey)).resolves.toEqual(afterSnapshot)
    await expect((await store.readBlob(beforeScopeKey, 'shared-blob'))?.text()).resolves.toBe('before')
    await expect((await store.readBlob(afterScopeKey, 'shared-blob'))?.text()).resolves.toBe('after')

    await store.deleteScopeBlobs(beforeScopeKey)
    await store.deleteSnapshot(beforeScopeKey)

    await expect(store.readSnapshot(beforeScopeKey)).resolves.toBeNull()
    await expect(store.readBlob(beforeScopeKey, 'shared-blob')).resolves.toBeNull()
    await expect(store.readSnapshot(afterScopeKey)).resolves.toEqual(afterSnapshot)
    await expect((await store.readBlob(afterScopeKey, 'shared-blob'))?.text()).resolves.toBe('after')
  })

  test('purges a legacy snapshot version instead of migrating it', async () => {
    const harness = createFakeIndexedDbHarness()
    harness.seedSnapshot('owner-1::order-1', {
      photos: [],
      draft: { draftId: 'legacy-1' },
    })
    harness.seedBlob('owner-1::order-1::blob-legacy', 'owner-1::order-1', new Blob(['legacy'], { type: 'image/jpeg' }))

    const store = createIndexedDbStartWorkOfflineStore({ openDatabase: harness.openDatabase })
    const snapshot = await store.readSnapshot('owner-1::order-1')

    expect(snapshot).toEqual(createEmptyStartWorkSessionSnapshotV2())
    await expect(store.readBlob('owner-1::order-1', 'blob-legacy')).resolves.toBeNull()
  })

  test('roundtrips during snapshot metadata and blobs in memory mode', async () => {
    const store = createMemoryDuringOfflineStore()
    const snapshot = {
      version: 1 as const,
      objects: {
        'local-object-1': {
          objectId: 'local-object-1',
          name: 'Skraplacz 4',
          isClientWarehouse: true,
          isMissingOnStore: false,
          completionMode: 'photos' as const,
          cancellationReason: null,
          cancelledAt: null,
          cancelledByRole: null,
          isLocalOnly: true,
          syncState: 'local' as const,
          syncError: null,
          pendingMutation: null,
          shots: {
            front: {
              clientPhotoId: 'front-1',
              blobKey: 'during-front-1',
              mediaId: null,
              contentType: 'image/jpeg',
              syncState: 'local' as const,
              syncError: null,
              completedAt: '2026-04-14T09:00:00.000Z',
            },
          },
          extraPhotos: [],
        },
      },
      cro: {
        status: 'pending_measurement' as const,
        quantityKg: '14.2',
        photos: {
          nameplate: {
            clientPhotoId: 'cro-nameplate-1',
            blobKey: 'during-cro-nameplate-1',
            mediaId: null,
            contentType: 'image/jpeg',
            syncState: 'local' as const,
            syncError: null,
            completedAt: '2026-04-14T09:05:00.000Z',
          },
        },
        syncState: 'idle' as const,
        syncError: null,
        pendingMutationId: null,
      },
    }

    await store.writeSnapshot('owner-1', 'order-1', snapshot)
    await store.writeBlob('owner-1', 'order-1', 'during-front-1', new Blob(['front'], { type: 'image/jpeg' }))
    await store.writeBlob('owner-1', 'order-1', 'during-cro-nameplate-1', new Blob(['cro'], { type: 'image/jpeg' }))

    await expect(store.readSnapshot('owner-1', 'order-1')).resolves.toEqual(snapshot)
    await expect(store.readBlob('owner-1', 'order-1', 'during-front-1')).resolves.toBeInstanceOf(Blob)
    await expect(store.readBlob('owner-1', 'order-1', 'during-cro-nameplate-1')).resolves.toBeInstanceOf(Blob)
  })

  test('purges a legacy during snapshot version instead of migrating it', async () => {
    const harness = createFakeIndexedDbHarness()
    harness.seedDuringSnapshot('owner-1::order-1', {
      objects: [],
      cro: { status: 'legacy' },
    })
    harness.seedDuringBlob('owner-1::order-1::during-legacy-blob', 'owner-1::order-1', new Blob(['legacy'], { type: 'image/jpeg' }))

    const store = createIndexedDbDuringOfflineStore({ openDatabase: harness.openDatabase })
    const snapshot = await store.readSnapshot('owner-1', 'order-1')

    expect(snapshot).toEqual({
      version: 2,
      objects: {},
      cro: null,
      notes: [],
    })
    await expect(store.readBlob('owner-1', 'order-1', 'during-legacy-blob')).resolves.toBeNull()
  })
})
