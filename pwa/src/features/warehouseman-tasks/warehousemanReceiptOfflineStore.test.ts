import { describe, expect, test } from 'vitest'
import { createMemoryWarehousemanReceiptOfflineStore } from './warehousemanReceiptOfflineStore'
import {
  hydrateWarehousemanReceiptDraft,
  isWarehousemanReceiptDraftEmpty,
  mergeWarehousemanReceiptSlots,
  serializeWarehousemanReceiptDraft,
  type WarehousemanReceiptDraft,
  type WarehousemanReceiptSnapshot,
} from './warehousemanReceiptDraft'
import { buildWarehousemanReceiptSlots } from './warehousemanReceiptSlots'

function createSnapshot(): WarehousemanReceiptSnapshot {
  return {
    version: 1,
    objects: {
      'object-1': {
        slots: {
          front: {
            slotKey: 'front',
            blobKey: 'receipt-front-1',
            contentType: 'image/jpeg',
            syncState: 'queued',
            syncError: null,
            capturedAt: '2026-06-05T09:00:00.000Z',
          },
        },
      },
    },
  }
}

describe('warehousemanReceiptOfflineStore', () => {
  test('roundtrips a receipt snapshot and per-slot blob in memory mode', async () => {
    const store = createMemoryWarehousemanReceiptOfflineStore()
    const snapshot = createSnapshot()

    await store.writeSnapshot('owner-1', 'order-1', snapshot)
    await store.writeBlob('owner-1', 'order-1', 'receipt-front-1', new Blob(['front'], { type: 'image/jpeg' }))

    await expect(store.readSnapshot('owner-1', 'order-1')).resolves.toEqual(snapshot)
    await expect(store.readBlob('owner-1', 'order-1', 'receipt-front-1')).resolves.toBeInstanceOf(Blob)
  })

  test('isolates blobs and snapshots per owner/order scope', async () => {
    const store = createMemoryWarehousemanReceiptOfflineStore()
    await store.writeBlob('owner-1', 'order-1', 'shared', new Blob(['a']))
    await store.writeBlob('owner-1', 'order-2', 'shared', new Blob(['b']))

    await store.deleteScopeBlobs('owner-1', 'order-1')

    await expect(store.readBlob('owner-1', 'order-1', 'shared')).resolves.toBeNull()
    await expect(store.readBlob('owner-1', 'order-2', 'shared')).resolves.toBeInstanceOf(Blob)
  })
})

describe('warehousemanReceiptDraft serialize/hydrate', () => {
  test('serialize drops the previewUrl and hydrate restores it from the blob resolver', () => {
    const draft: WarehousemanReceiptDraft = {
      objects: {
        'object-1': {
          slots: {
            front: {
              slotKey: 'front',
              blobKey: 'receipt-front-1',
              previewUrl: 'blob:live-url',
              contentType: 'image/jpeg',
              syncState: 'queued',
              syncError: null,
              capturedAt: '2026-06-05T09:00:00.000Z',
            },
          },
        },
      },
    }

    const snapshot = serializeWarehousemanReceiptDraft(draft)
    expect((snapshot.objects['object-1'].slots.front as Record<string, unknown>).previewUrl).toBeUndefined()

    const hydrated = hydrateWarehousemanReceiptDraft(snapshot, (blobKey) => (blobKey ? `blob:restored-${blobKey}` : null))
    expect(hydrated.objects['object-1'].slots.front?.previewUrl).toBe('blob:restored-receipt-front-1')
    expect(hydrated.objects['object-1'].slots.front?.syncState).toBe('queued')
  })

  test('reports an empty draft when no slots are captured', () => {
    expect(isWarehousemanReceiptDraftEmpty({ objects: {} })).toBe(true)
    expect(isWarehousemanReceiptDraftEmpty({ objects: { 'object-1': { slots: {} } } })).toBe(true)
  })

  test('merges a queued local slot over the remote view as complete with the local preview', () => {
    const remoteSlots = buildWarehousemanReceiptSlots([])
    expect(remoteSlots.find((slot) => slot.slotKey === 'front')?.isComplete).toBe(false)

    const merged = mergeWarehousemanReceiptSlots(remoteSlots, {
      slots: {
        front: {
          slotKey: 'front',
          blobKey: 'receipt-object-1-front',
          previewUrl: 'blob:local-front',
          contentType: 'image/jpeg',
          syncState: 'queued',
          syncError: null,
          capturedAt: '2026-06-05T09:00:00.000Z',
        },
      },
    })

    const front = merged.find((slot) => slot.slotKey === 'front')
    expect(front?.isComplete).toBe(true)
    expect(front?.previewUrl).toBe('blob:local-front')
    // Untouched slots stay incomplete.
    expect(merged.find((slot) => slot.slotKey === 'left')?.isComplete).toBe(false)
  })
})
