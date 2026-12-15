import type { DuringLocalPhoto, DuringWorkflowDraft } from './duringWorkflowTypes'

type Listener = () => void

function revokePreviewUrl(previewUrl: string | null) {
  if (previewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(previewUrl)
  }
}

function revokePhoto(photo: DuringLocalPhoto | undefined) {
  if (!photo) {
    return
  }

  revokePreviewUrl(photo.previewUrl)
}

function revokeDraft(draft: DuringWorkflowDraft) {
  for (const objectDraft of Object.values(draft.objects)) {
    for (const photo of Object.values(objectDraft.shots)) {
      revokePhoto(photo)
    }
    for (const photo of objectDraft.extraPhotos) {
      revokePhoto(photo)
    }
  }

  if (!draft.cro) {
    return
  }

  for (const photo of Object.values(draft.cro.photos)) {
    revokePhoto(photo)
  }
}

function createEmptyDraft(): DuringWorkflowDraft {
  return {
    objects: {},
    cro: null,
    notes: [],
  }
}

class DuringWorkflowStore {
  private readonly listeners = new Set<Listener>()
  private snapshot = createEmptyDraft()

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)

    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = () => this.snapshot

  update(updater: (current: DuringWorkflowDraft) => DuringWorkflowDraft) {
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
    this.snapshot = createEmptyDraft()
    for (const listener of this.listeners) {
      listener()
    }
  }

  dispose() {
    this.reset()
    this.listeners.clear()
  }
}

const registry = new Map<string, DuringWorkflowStore>()

export function getOrCreateDuringWorkflowStore(scopeKey: string): DuringWorkflowStore {
  const existing = registry.get(scopeKey)
  if (existing) {
    return existing
  }

  const store = new DuringWorkflowStore()
  registry.set(scopeKey, store)
  return store
}

export function clearDuringWorkflowStore(scopeKey: string) {
  const existing = registry.get(scopeKey)
  existing?.dispose()
  registry.delete(scopeKey)
}
