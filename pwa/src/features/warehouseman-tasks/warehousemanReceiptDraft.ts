import {
  WAREHOUSEMAN_RECEIPT_SLOT_KEYS,
  type WarehousemanReceiptSlotKey,
  type WarehousemanReceiptSlotVm,
} from './warehousemanReceiptSlots'

export type WarehousemanReceiptSlotSyncState = 'local' | 'syncing' | 'synced' | 'queued' | 'error'

// Per-slot capture state. Each of the 5 receipt slots syncs independently: a slot parked offline as
// 'queued' never blocks the others (one slot's upload failure is isolated to that slot).
export type WarehousemanReceiptSlotDraft = {
  slotKey: WarehousemanReceiptSlotKey
  blobKey: string | null
  previewUrl: string | null
  contentType: string | null
  syncState: WarehousemanReceiptSlotSyncState
  syncError: string | null
  capturedAt: string | null
}

export type WarehousemanObjectReceiptDraft = {
  slots: Partial<Record<WarehousemanReceiptSlotKey, WarehousemanReceiptSlotDraft>>
}

export type WarehousemanReceiptDraft = {
  objects: Record<string, WarehousemanObjectReceiptDraft>
}

// Persisted form: no live previewUrl (blob: URLs are not serializable; rehydrated from IndexedDB).
export type WarehousemanReceiptSlotSnapshot = {
  slotKey: WarehousemanReceiptSlotKey
  blobKey: string | null
  contentType: string | null
  syncState: WarehousemanReceiptSlotSyncState
  syncError: string | null
  capturedAt: string | null
}

export type WarehousemanReceiptObjectSnapshot = {
  slots: Partial<Record<WarehousemanReceiptSlotKey, WarehousemanReceiptSlotSnapshot>>
}

export type WarehousemanReceiptSnapshot = {
  version: 1
  objects: Record<string, WarehousemanReceiptObjectSnapshot>
}

export function createEmptyWarehousemanReceiptDraft(): WarehousemanReceiptDraft {
  return { objects: {} }
}

export function createEmptyWarehousemanReceiptSnapshot(): WarehousemanReceiptSnapshot {
  return { version: 1, objects: {} }
}

function cloneSlotSnapshot(slot: WarehousemanReceiptSlotSnapshot): WarehousemanReceiptSlotSnapshot {
  return {
    slotKey: slot.slotKey,
    blobKey: slot.blobKey,
    contentType: slot.contentType,
    syncState: slot.syncState,
    syncError: slot.syncError,
    capturedAt: slot.capturedAt,
  }
}

function cloneSlots<T extends { slots: Partial<Record<WarehousemanReceiptSlotKey, WarehousemanReceiptSlotSnapshot>> }>(
  object: T,
): Partial<Record<WarehousemanReceiptSlotKey, WarehousemanReceiptSlotSnapshot>> {
  const next: Partial<Record<WarehousemanReceiptSlotKey, WarehousemanReceiptSlotSnapshot>> = {}
  for (const key of WAREHOUSEMAN_RECEIPT_SLOT_KEYS) {
    const slot = object.slots[key]
    if (slot) {
      next[key] = cloneSlotSnapshot(slot)
    }
  }

  return next
}

export function cloneWarehousemanReceiptSnapshot(snapshot: WarehousemanReceiptSnapshot): WarehousemanReceiptSnapshot {
  const objects: WarehousemanReceiptSnapshot['objects'] = {}
  for (const [objectId, object] of Object.entries(snapshot.objects)) {
    objects[objectId] = { slots: cloneSlots(object) }
  }

  return { version: 1, objects }
}

export function isWarehousemanReceiptSnapshot(value: unknown): value is WarehousemanReceiptSnapshot {
  if (!value || typeof value !== 'object') {
    return false
  }

  const snapshot = value as Partial<WarehousemanReceiptSnapshot>
  return snapshot.version === 1 && !!snapshot.objects && typeof snapshot.objects === 'object'
}

export function serializeWarehousemanReceiptDraft(draft: WarehousemanReceiptDraft): WarehousemanReceiptSnapshot {
  const objects: WarehousemanReceiptSnapshot['objects'] = {}
  for (const [objectId, object] of Object.entries(draft.objects)) {
    const slots: WarehousemanReceiptObjectSnapshot['slots'] = {}
    for (const key of WAREHOUSEMAN_RECEIPT_SLOT_KEYS) {
      const slot = object.slots[key]
      if (slot) {
        slots[key] = {
          slotKey: slot.slotKey,
          blobKey: slot.blobKey,
          contentType: slot.contentType,
          syncState: slot.syncState,
          syncError: slot.syncError,
          capturedAt: slot.capturedAt,
        }
      }
    }
    objects[objectId] = { slots }
  }

  return { version: 1, objects }
}

export function hydrateWarehousemanReceiptDraft(
  snapshot: WarehousemanReceiptSnapshot,
  previewResolver: (blobKey: string | null) => string | null,
): WarehousemanReceiptDraft {
  const objects: WarehousemanReceiptDraft['objects'] = {}
  for (const [objectId, object] of Object.entries(snapshot.objects)) {
    const slots: WarehousemanObjectReceiptDraft['slots'] = {}
    for (const key of WAREHOUSEMAN_RECEIPT_SLOT_KEYS) {
      const slot = object.slots[key]
      if (slot) {
        slots[key] = {
          slotKey: slot.slotKey,
          blobKey: slot.blobKey,
          contentType: slot.contentType,
          syncState: slot.syncState,
          syncError: slot.syncError,
          capturedAt: slot.capturedAt,
          previewUrl: previewResolver(slot.blobKey),
        }
      }
    }
    objects[objectId] = { slots }
  }

  return { objects }
}

export function collectReceiptBlobKeys(draft: WarehousemanObjectReceiptDraft | null | undefined): string[] {
  if (!draft) {
    return []
  }

  return Object.values(draft.slots).flatMap((slot) => (slot?.blobKey ? [slot.blobKey] : []))
}

export function isWarehousemanReceiptDraftEmpty(draft: WarehousemanReceiptDraft): boolean {
  return Object.values(draft.objects).every((object) => Object.keys(object.slots).length === 0)
}

// Overlays locally captured slots (syncing/queued/synced) on top of the remote slot view so a slot
// saved offline shows as complete with its local preview, even before the backend confirms it.
export function mergeWarehousemanReceiptSlots(
  remoteSlots: WarehousemanReceiptSlotVm[],
  objectDraft: WarehousemanObjectReceiptDraft | null | undefined,
): WarehousemanReceiptSlotVm[] {
  if (!objectDraft) {
    return remoteSlots
  }

  return remoteSlots.map((vm) => {
    const local = objectDraft.slots[vm.slotKey]
    if (local && (local.syncState === 'syncing' || local.syncState === 'queued' || local.syncState === 'synced')) {
      return {
        ...vm,
        isComplete: true,
        previewUrl: local.previewUrl ?? vm.previewUrl,
      }
    }

    return vm
  })
}
