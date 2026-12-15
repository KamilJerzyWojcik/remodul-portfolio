import {
  createEmptyWarehousemanReceiptDraft,
  type WarehousemanReceiptDraft,
  type WarehousemanReceiptSlotDraft,
} from './warehousemanReceiptDraft'

type Listener = () => void

function revokePreviewUrl(previewUrl: string | null) {
  if (previewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(previewUrl)
  }
}

function revokeSlot(slot: WarehousemanReceiptSlotDraft | undefined) {
  if (slot) {
    revokePreviewUrl(slot.previewUrl)
  }
}

function revokeDraft(draft: WarehousemanReceiptDraft) {
  for (const object of Object.values(draft.objects)) {
    for (const slot of Object.values(object.slots)) {
      revokeSlot(slot)
    }
  }
}

class WarehousemanReceiptStore {
  private readonly listeners = new Set<Listener>()
  private snapshot = createEmptyWarehousemanReceiptDraft()

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)

    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = () => this.snapshot

  update(updater: (current: WarehousemanReceiptDraft) => WarehousemanReceiptDraft) {
    const previous = this.snapshot
    const next = updater(previous)
    this.snapshot = next
    if (previous !== next) {
      for (const listener of this.listeners) {
        listener()
      }
    }
  }

  reset() {
    revokeDraft(this.snapshot)
    this.snapshot = createEmptyWarehousemanReceiptDraft()
    for (const listener of this.listeners) {
      listener()
    }
  }

  dispose() {
    this.reset()
    this.listeners.clear()
  }
}

const registry = new Map<string, WarehousemanReceiptStore>()

export function getOrCreateWarehousemanReceiptStore(scopeKey: string): WarehousemanReceiptStore {
  const existing = registry.get(scopeKey)
  if (existing) {
    return existing
  }

  const store = new WarehousemanReceiptStore()
  registry.set(scopeKey, store)
  return store
}

export function clearWarehousemanReceiptStore(scopeKey: string) {
  const existing = registry.get(scopeKey)
  existing?.dispose()
  registry.delete(scopeKey)
}
