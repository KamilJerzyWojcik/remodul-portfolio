import { useCallback, useEffect, useMemo } from 'react'
import { useSyncExternalStore } from 'react'
import { ApiError } from '../../shared/api/apiClient'
import { useOnlineStatus } from '../../shared/useOnlineStatus'
import { useAuth } from '../auth/AuthContext'
import { buildStartWorkOwnerKey, buildStartWorkSessionScope } from '../tasks/workflow/workflowOwnerScope'
import { uploadWarehousemanReceiptSlot } from './warehousemanTasksApi'
import { warehousemanReceiptOfflineStore } from './warehousemanReceiptOfflineStore'
import { getOrCreateWarehousemanReceiptStore } from './warehousemanReceiptStore'
import { useWarehousemanReceiptPersistence } from './useWarehousemanReceiptPersistence'
import {
  createEmptyWarehousemanReceiptDraft,
  type WarehousemanReceiptDraft,
  type WarehousemanReceiptSlotDraft,
} from './warehousemanReceiptDraft'
import { WAREHOUSEMAN_RECEIPT_SLOT_KEYS, type WarehousemanReceiptSlotKey } from './warehousemanReceiptSlots'

export type SaveReceiptSlotResult = 'synced' | 'queued' | 'error'

// Stable references for the store-less fallback (no session yet). useSyncExternalStore requires
// getSnapshot/subscribe to be referentially stable, otherwise it re-renders in a loop.
const EMPTY_RECEIPT_DRAFT: WarehousemanReceiptDraft = { objects: {} }
const getEmptyReceiptDraft = () => EMPTY_RECEIPT_DRAFT
const noopSubscribe = () => () => undefined

type UseWarehousemanReceiptDraftResult = {
  draft: WarehousemanReceiptDraft
  slotDraft: (objectId: string, slotKey: WarehousemanReceiptSlotKey) => WarehousemanReceiptSlotDraft | null
  saveSlot: (objectId: string, slotKey: WarehousemanReceiptSlotKey, file: File) => Promise<SaveReceiptSlotResult>
  retryQueuedSlots: (objectId: string) => Promise<void>
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function isReceiptNetworkFailure(error: unknown): boolean {
  if (isBrowserOffline()) {
    return true
  }

  if (error instanceof ApiError) {
    return error.status === 0 || error.code === 'NETWORK_ERROR'
  }

  return error instanceof Error && error.message === 'Network error'
}

function buildSlotBlobKey(objectId: string, slotKey: WarehousemanReceiptSlotKey): string {
  // Deterministic per (object, slot): a re-capture overwrites the same buffered blob, and the backend
  // PUT is idempotent per slotKey, so retries never duplicate.
  return `receipt-${objectId}-${slotKey}`
}

function createObjectUrl(file: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
}

export function useWarehousemanReceiptDraft(orderId: string | null | undefined): UseWarehousemanReceiptDraftResult {
  const { session } = useAuth()
  const ownerKey = buildStartWorkOwnerKey(session)
  const scopeKey = orderId && ownerKey ? buildStartWorkSessionScope(ownerKey, orderId) : null
  const store = useMemo(() => (scopeKey ? getOrCreateWarehousemanReceiptStore(scopeKey) : null), [scopeKey])
  const isOnline = useOnlineStatus()

  const draft = useSyncExternalStore(
    store?.subscribe ?? noopSubscribe,
    store?.getSnapshot ?? getEmptyReceiptDraft,
    getEmptyReceiptDraft,
  )

  useWarehousemanReceiptPersistence({ ownerKey, orderId, store, draft })

  const patchDraft = useCallback((updater: (current: WarehousemanReceiptDraft) => WarehousemanReceiptDraft) => {
    store?.update(updater)
  }, [store])

  const readDraft = useCallback(() => store?.getSnapshot() ?? createEmptyWarehousemanReceiptDraft(), [store])

  const patchSlot = useCallback((
    objectId: string,
    slotKey: WarehousemanReceiptSlotKey,
    updater: (slot: WarehousemanReceiptSlotDraft) => WarehousemanReceiptSlotDraft,
    base?: WarehousemanReceiptSlotDraft,
  ) => {
    patchDraft((current) => {
      const object = current.objects[objectId] ?? { slots: {} }
      const existing = object.slots[slotKey] ?? base
      if (!existing) {
        return current
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...object,
            slots: { ...object.slots, [slotKey]: updater(existing) },
          },
        },
      }
    })
  }, [patchDraft])

  // Uploads one slot. On a network failure the slot is parked as 'queued' (blob already buffered in
  // IndexedDB) so it retries on reconnect. Each slot is independent — one failure never blocks others.
  const uploadSlot = useCallback(async (
    objectId: string,
    slotKey: WarehousemanReceiptSlotKey,
    file: File,
  ): Promise<SaveReceiptSlotResult> => {
    if (!orderId) {
      return 'queued'
    }

    try {
      await uploadWarehousemanReceiptSlot(orderId, objectId, slotKey, file)
      patchSlot(objectId, slotKey, (slot) => ({ ...slot, file: null, syncState: 'synced', syncError: null }))
      return 'synced'
    } catch (error) {
      if (isReceiptNetworkFailure(error)) {
        patchSlot(objectId, slotKey, (slot) => ({ ...slot, syncState: 'queued', syncError: null }))
        return 'queued'
      }

      patchSlot(objectId, slotKey, (slot) => ({ ...slot, syncState: 'error', syncError: 'upload-failed' }))
      return 'error'
    }
  }, [orderId, patchSlot])

  const saveSlot = useCallback(async (
    objectId: string,
    slotKey: WarehousemanReceiptSlotKey,
    file: File,
  ): Promise<SaveReceiptSlotResult> => {
    const blobKey = buildSlotBlobKey(objectId, slotKey)
    if (ownerKey && orderId) {
      await warehousemanReceiptOfflineStore.writeBlob(ownerKey, orderId, blobKey, file)
    }

    const optimisticSlot: WarehousemanReceiptSlotDraft = {
      slotKey,
      blobKey,
      previewUrl: createObjectUrl(file),
      contentType: file.type || 'image/jpeg',
      syncState: 'syncing',
      syncError: null,
      capturedAt: new Date().toISOString(),
    }

    patchDraft((current) => {
      const object = current.objects[objectId] ?? { slots: {} }
      const previous = object.slots[slotKey]
      if (previous?.previewUrl && previous.previewUrl.startsWith('blob:') && previous.previewUrl !== optimisticSlot.previewUrl) {
        URL.revokeObjectURL(previous.previewUrl)
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: { ...object, slots: { ...object.slots, [slotKey]: optimisticSlot } },
        },
      }
    })

    if (!orderId) {
      patchSlot(objectId, slotKey, (slot) => ({ ...slot, syncState: 'queued' }))
      return 'queued'
    }

    return uploadSlot(objectId, slotKey, file)
  }, [orderId, ownerKey, patchDraft, patchSlot, uploadSlot])

  // Re-sends slots parked as 'queued' once connectivity is back. Reads the buffered blob from
  // IndexedDB and re-PUTs it; the slotKey makes the backend idempotent. Per-slot — isolated failures.
  const retryQueuedSlots = useCallback(async (targetObjectId: string) => {
    if (!orderId || !ownerKey || isBrowserOffline()) {
      return
    }

    const object = readDraft().objects[targetObjectId]
    if (!object) {
      return
    }

    for (const slotKey of WAREHOUSEMAN_RECEIPT_SLOT_KEYS) {
      const slot = object.slots[slotKey]
      if (!slot || slot.syncState !== 'queued' || !slot.blobKey) {
        continue
      }

      const blob = await warehousemanReceiptOfflineStore.readBlob(ownerKey, orderId, slot.blobKey)
      if (!blob) {
        continue
      }

      const file = blob instanceof File
        ? blob
        : new File([blob], `${slot.blobKey}.jpg`, { type: slot.contentType ?? 'image/jpeg' })

      patchSlot(targetObjectId, slotKey, (current) => ({ ...current, syncState: 'syncing' }))
      await uploadSlot(targetObjectId, slotKey, file)
    }
  }, [orderId, ownerKey, patchSlot, readDraft, uploadSlot])

  useEffect(() => {
    if (!orderId || !isOnline) {
      return
    }

    for (const [objectId, object] of Object.entries(draft.objects)) {
      if (Object.values(object.slots).some((slot) => slot?.syncState === 'queued')) {
        void retryQueuedSlots(objectId)
      }
    }
  }, [draft.objects, isOnline, orderId, retryQueuedSlots])

  const slotDraft = useCallback((objectId: string, slotKey: WarehousemanReceiptSlotKey) => (
    draft.objects[objectId]?.slots[slotKey] ?? null
  ), [draft.objects])

  return { draft, slotDraft, saveSlot, retryQueuedSlots }
}
