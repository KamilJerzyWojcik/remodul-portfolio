export type DuringShotKey = 'front' | 'right' | 'left' | 'back'
export type DuringCroPhotoKey = 'nameplate' | 'scaleWithCylinder'

export type DuringLocalPhoto = {
  clientPhotoId: string
  blobKey: string | null
  previewUrl: string | null
  file: File | null
  mediaId: string | null
  contentType: string | null
  syncState: 'local' | 'syncing' | 'synced' | 'queued' | 'error'
  syncError: string | null
  completedAt: string | null
}

export type DuringObjectMutationKind = 'identity' | 'cancel' | 'restore' | 'delete'

export type DuringObjectPendingMutation = {
  kind: DuringObjectMutationKind
  mutationId: string
  reason?: string
}

export type DuringObjectDraft = {
  objectId: string
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  completionMode: 'photos' | 'cancelled_with_reason'
  cancellationReason: string | null
  cancelledAt: string | null
  cancelledByRole: string | null
  isLocalOnly: boolean
  syncState: 'local' | 'syncing' | 'synced' | 'queued' | 'error'
  syncError: string | null
  // Stable, replayable scalar mutation parked for offline retry (identity/cancel/restore/delete).
  // Photos are tracked separately via per-photo syncState + clientPhotoId.
  pendingMutation: DuringObjectPendingMutation | null
  shots: Partial<Record<DuringShotKey, DuringLocalPhoto>>
  extraPhotos: DuringLocalPhoto[]
}

export type DuringCroDraft = {
  status: 'pending_measurement' | 'measured' | 'deferred_to_coordinator'
  quantityKg: string
  photos: Partial<Record<DuringCroPhotoKey, DuringLocalPhoto>>
  syncState: 'idle' | 'syncing' | 'synced' | 'queued' | 'error'
  syncError: string | null
  // Stable, replayable mutation id for the CRO snapshot / delegation parked for offline retry.
  pendingMutationId: string | null
}

export type DuringNoteSyncState = 'queued' | 'syncing' | 'synced' | 'error'

export type DuringNoteDraft = {
  clientNoteId: string
  body: string
  createdAt: string
  mutationId: string
  syncState: DuringNoteSyncState
  syncError: string | null
}

export type DuringWorkflowDraft = {
  objects: Record<string, DuringObjectDraft>
  cro: DuringCroDraft | null
  notes?: DuringNoteDraft[]
}

export type DuringOfflinePhotoSnapshot = {
  clientPhotoId: string
  blobKey: string | null
  mediaId: string | null
  contentType: string | null
  syncState: DuringLocalPhoto['syncState']
  syncError: string | null
  completedAt: string | null
}

export type DuringOfflineObjectSnapshot = {
  objectId: string
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  completionMode: DuringObjectDraft['completionMode']
  cancellationReason: string | null
  cancelledAt: string | null
  cancelledByRole: string | null
  isLocalOnly: boolean
  syncState: DuringObjectDraft['syncState']
  syncError: string | null
  pendingMutation?: DuringObjectPendingMutation | null
  shots: Partial<Record<DuringShotKey, DuringOfflinePhotoSnapshot>>
  extraPhotos: DuringOfflinePhotoSnapshot[]
}

export type DuringOfflineCroSnapshot = {
  status: DuringCroDraft['status']
  quantityKg: string
  photos: Partial<Record<DuringCroPhotoKey, DuringOfflinePhotoSnapshot>>
  syncState: DuringCroDraft['syncState']
  syncError: string | null
  pendingMutationId?: string | null
}

export type DuringWorkflowSnapshotV1 = {
  version: 1
  objects: Record<string, DuringOfflineObjectSnapshot>
  cro: DuringOfflineCroSnapshot | null
}

export type DuringOfflineNoteSnapshot = {
  clientNoteId: string
  body: string
  createdAt: string
  mutationId: string
  syncState: DuringNoteSyncState
  syncError: string | null
}

export type DuringWorkflowSnapshotV2 = {
  version: 2
  objects: Record<string, DuringOfflineObjectSnapshot>
  cro: DuringOfflineCroSnapshot | null
  notes: DuringOfflineNoteSnapshot[]
}

export type DuringWorkflowSnapshot = DuringWorkflowSnapshotV1 | DuringWorkflowSnapshotV2

export type DuringNoteVm = {
  noteId: string
  body: string
  createdAt: string
  addedByRole: string | null
  mutationId: string | null
  syncState: DuringNoteSyncState
  syncError: string | null
}

export type DuringObjectListItemVm = {
  objectId: string
  name: string
  badge: string | null
  isMissingOnStore: boolean
  isCancelledWithReason: boolean
  done: boolean
  isLocalOnly: boolean
}

export type DuringObjectDetailShotVm = {
  key: DuringShotKey
  label: string
  status: 'missing' | 'pending' | 'confirmed' | 'error'
  done: boolean
  previewUrl: string | null
  syncState: 'missing' | DuringLocalPhoto['syncState'] | 'done'
  syncError: string | null
  interactionKind: 'next' | 'preview' | 'locked'
}

export type DuringObjectPrimaryActionVm =
  | {
      kind: 'start-required' | 'continue-required'
      enabled: boolean
      shotKey: DuringShotKey
    }
  | {
      kind: 'add-extra-photo'
      enabled: boolean
      shotKey: null
    }

export type DuringObjectExtraPhotoVm = {
  id: string
  label: string
  previewUrl: string | null
  source: 'remote' | 'local'
  canReplace: boolean
}

export type DuringObjectDetailVm = {
  objectId: string
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  isCancelledWithReason: boolean
  cancellationReason: string | null
  cancelledAt: string | null
  cancelledByRole: string | null
  badge: string | null
  syncError: string | null
  isLocalOnly: boolean
  canCaptureRequiredShots: boolean
  nextRequiredShotKey: DuringShotKey | null
  requiredCompleted: number
  requiredProgressLabel: string
  primaryAction: DuringObjectPrimaryActionVm
  requiredShots: DuringObjectDetailShotVm[]
  extraPhotos: DuringObjectExtraPhotoVm[]
  canAddExtraPhotos: boolean
  canDelete: boolean
}

export type DuringCroDetailVm = {
  required: boolean
  status: 'not_required' | 'pending_measurement' | 'measured' | 'deferred_to_coordinator' | 'confirmed_by_coordinator'
  quantityKg: string
  hasAnyData: boolean
  photos: Array<{
    key: DuringCroPhotoKey
    label: string
    done: boolean
    previewUrl: string | null
    syncState: 'missing' | DuringLocalPhoto['syncState'] | 'done'
  }>
}
