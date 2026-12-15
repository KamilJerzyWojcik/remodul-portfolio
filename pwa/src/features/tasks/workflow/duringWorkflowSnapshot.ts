import type {
  DuringCroPhotoKey,
  DuringOfflineNoteSnapshot,
  DuringLocalPhoto,
  DuringObjectDraft,
  DuringShotKey,
  DuringWorkflowDraft,
  DuringWorkflowSnapshot,
  DuringWorkflowSnapshotV1,
  DuringWorkflowSnapshotV2,
} from './duringWorkflowTypes'

function cloneOfflinePhoto(photo: {
  clientPhotoId: string
  blobKey: string | null
  mediaId: string | null
  contentType: string | null
  syncState: DuringLocalPhoto['syncState']
  syncError: string | null
  completedAt: string | null
}) {
  return {
    clientPhotoId: photo.clientPhotoId,
    blobKey: photo.blobKey,
    mediaId: photo.mediaId,
    contentType: photo.contentType,
    syncState: photo.syncState,
    syncError: photo.syncError,
    completedAt: photo.completedAt,
  }
}

function cloneObjectShots(shots: Partial<Record<DuringShotKey, ReturnType<typeof cloneOfflinePhoto>>>) {
  const next: Partial<Record<DuringShotKey, ReturnType<typeof cloneOfflinePhoto>>> = {}
  for (const key of Object.keys(shots) as DuringShotKey[]) {
    const photo = shots[key]
    if (photo) {
      next[key] = cloneOfflinePhoto(photo)
    }
  }

  return next
}

function cloneCroPhotos(photos: Partial<Record<DuringCroPhotoKey, ReturnType<typeof cloneOfflinePhoto>>>) {
  const next: Partial<Record<DuringCroPhotoKey, ReturnType<typeof cloneOfflinePhoto>>> = {}
  for (const key of Object.keys(photos) as DuringCroPhotoKey[]) {
    const photo = photos[key]
    if (photo) {
      next[key] = cloneOfflinePhoto(photo)
    }
  }

  return next
}

function cloneOfflineNote(note: DuringOfflineNoteSnapshot): DuringOfflineNoteSnapshot {
  return {
    clientNoteId: note.clientNoteId,
    body: note.body,
    createdAt: note.createdAt,
    mutationId: note.mutationId,
    syncState: note.syncState,
    syncError: note.syncError,
  }
}

export function createEmptyDuringWorkflowSnapshotV1(): DuringWorkflowSnapshotV1 {
  return {
    version: 1,
    objects: {},
    cro: null,
  }
}

export function createEmptyDuringWorkflowSnapshotV2(): DuringWorkflowSnapshotV2 {
  return {
    version: 2,
    objects: {},
    cro: null,
    notes: [],
  }
}

export function cloneDuringWorkflowSnapshotV1(snapshot: DuringWorkflowSnapshotV1): DuringWorkflowSnapshotV1 {
  const objects: DuringWorkflowSnapshotV1['objects'] = {}

  for (const [objectId, objectSnapshot] of Object.entries(snapshot.objects)) {
    objects[objectId] = {
      objectId: objectSnapshot.objectId,
      name: objectSnapshot.name,
      isClientWarehouse: objectSnapshot.isClientWarehouse,
      isMissingOnStore: objectSnapshot.isMissingOnStore ?? false,
      completionMode: objectSnapshot.completionMode ?? 'photos',
      cancellationReason: objectSnapshot.cancellationReason ?? null,
      cancelledAt: objectSnapshot.cancelledAt ?? null,
      cancelledByRole: objectSnapshot.cancelledByRole ?? null,
      isLocalOnly: objectSnapshot.isLocalOnly,
      syncState: objectSnapshot.syncState,
      syncError: objectSnapshot.syncError,
      pendingMutation: objectSnapshot.pendingMutation ?? null,
      shots: cloneObjectShots(objectSnapshot.shots),
      extraPhotos: objectSnapshot.extraPhotos.map(cloneOfflinePhoto),
    }
  }

  return {
    version: 1,
    objects,
    cro: snapshot.cro
      ? {
          status: snapshot.cro.status,
          quantityKg: snapshot.cro.quantityKg,
          photos: cloneCroPhotos(snapshot.cro.photos),
          syncState: snapshot.cro.syncState,
          syncError: snapshot.cro.syncError,
          pendingMutationId: snapshot.cro.pendingMutationId ?? null,
        }
      : null,
  }
}

export function cloneDuringWorkflowSnapshotV2(snapshot: DuringWorkflowSnapshotV2): DuringWorkflowSnapshotV2 {
  const base = cloneDuringWorkflowSnapshotV1({
    version: 1,
    objects: snapshot.objects,
    cro: snapshot.cro,
  })

  return {
    version: 2,
    objects: base.objects,
    cro: base.cro,
    notes: snapshot.notes.map(cloneOfflineNote),
  }
}

export function cloneDuringWorkflowSnapshot(snapshot: DuringWorkflowSnapshot): DuringWorkflowSnapshot {
  return snapshot.version === 2
    ? cloneDuringWorkflowSnapshotV2(snapshot)
    : cloneDuringWorkflowSnapshotV1(snapshot)
}

export function isDuringWorkflowSnapshotV1(value: unknown): value is DuringWorkflowSnapshotV1 {
  if (!value || typeof value !== 'object') {
    return false
  }

  return (value as { version?: unknown }).version === 1
}

export function isDuringWorkflowSnapshotV2(value: unknown): value is DuringWorkflowSnapshotV2 {
  if (!value || typeof value !== 'object') {
    return false
  }

  const snapshot = value as Partial<DuringWorkflowSnapshotV2>
  return snapshot.version === 2 && Array.isArray(snapshot.notes)
}

export function isDuringWorkflowSnapshot(value: unknown): value is DuringWorkflowSnapshot {
  return isDuringWorkflowSnapshotV1(value) || isDuringWorkflowSnapshotV2(value)
}

export function serializeDuringWorkflowDraft(draft: DuringWorkflowDraft): DuringWorkflowSnapshotV2 {
  const objects: DuringWorkflowSnapshotV2['objects'] = {}

  for (const [objectId, objectDraft] of Object.entries(draft.objects)) {
    objects[objectId] = {
      objectId: objectDraft.objectId,
      name: objectDraft.name,
      isClientWarehouse: objectDraft.isClientWarehouse,
      isMissingOnStore: objectDraft.isMissingOnStore,
      completionMode: objectDraft.completionMode,
      cancellationReason: objectDraft.cancellationReason,
      cancelledAt: objectDraft.cancelledAt,
      cancelledByRole: objectDraft.cancelledByRole,
      isLocalOnly: objectDraft.isLocalOnly,
      syncState: objectDraft.syncState,
      syncError: objectDraft.syncError,
      pendingMutation: objectDraft.pendingMutation ?? null,
      shots: Object.fromEntries(
        Object.entries(objectDraft.shots).flatMap(([key, photo]) => (
          photo
            ? [[key, cloneOfflinePhoto(photo)]]
            : []
        )),
      ) as DuringObjectDraft['shots'],
      extraPhotos: objectDraft.extraPhotos.map(cloneOfflinePhoto),
    }
  }

  return {
    version: 2,
    objects,
    cro: draft.cro
      ? {
          status: draft.cro.status,
          quantityKg: draft.cro.quantityKg,
          photos: Object.fromEntries(
            Object.entries(draft.cro.photos).flatMap(([key, photo]) => (
              photo
                ? [[key, cloneOfflinePhoto(photo)]]
                : []
            )),
          ) as NonNullable<DuringWorkflowSnapshotV1['cro']>['photos'],
          syncState: draft.cro.syncState,
          syncError: draft.cro.syncError,
          pendingMutationId: draft.cro.pendingMutationId ?? null,
        }
      : null,
    notes: (draft.notes ?? []).map((note) => ({
      clientNoteId: note.clientNoteId,
      body: note.body,
      createdAt: note.createdAt,
      mutationId: note.mutationId,
      syncState: note.syncState,
      syncError: note.syncError,
    })),
  }
}

export function hydrateDuringWorkflowDraft(
  snapshot: DuringWorkflowSnapshot,
  previewResolver: (blobKey: string | null) => string | null,
): DuringWorkflowDraft {
  const objects: DuringWorkflowDraft['objects'] = {}

  for (const [objectId, objectSnapshot] of Object.entries(snapshot.objects)) {
    objects[objectId] = {
      objectId: objectSnapshot.objectId,
      name: objectSnapshot.name,
      isClientWarehouse: objectSnapshot.isClientWarehouse,
      isMissingOnStore: objectSnapshot.isMissingOnStore ?? false,
      completionMode: objectSnapshot.completionMode ?? 'photos',
      cancellationReason: objectSnapshot.cancellationReason ?? null,
      cancelledAt: objectSnapshot.cancelledAt ?? null,
      cancelledByRole: objectSnapshot.cancelledByRole ?? null,
      isLocalOnly: objectSnapshot.isLocalOnly,
      syncState: objectSnapshot.syncState,
      syncError: objectSnapshot.syncError,
      pendingMutation: objectSnapshot.pendingMutation ?? null,
      shots: Object.fromEntries(
        Object.entries(objectSnapshot.shots).flatMap(([key, photo]) => (
          photo
            ? [[key, {
                ...cloneOfflinePhoto(photo),
                previewUrl: previewResolver(photo.blobKey),
                file: null,
              }]]
            : []
        )),
      ) as DuringWorkflowDraft['objects'][string]['shots'],
      extraPhotos: objectSnapshot.extraPhotos.map((photo) => ({
        ...cloneOfflinePhoto(photo),
        previewUrl: previewResolver(photo.blobKey),
        file: null,
      })),
    }
  }

  return {
    objects,
    cro: snapshot.cro
      ? {
          status: snapshot.cro.status,
          quantityKg: snapshot.cro.quantityKg,
          photos: Object.fromEntries(
            Object.entries(snapshot.cro.photos).flatMap(([key, photo]) => (
              photo
                ? [[key, {
                    ...cloneOfflinePhoto(photo),
                    previewUrl: previewResolver(photo.blobKey),
                    file: null,
                  }]]
                : []
            )),
          ) as NonNullable<DuringWorkflowDraft['cro']>['photos'],
          syncState: snapshot.cro.syncState,
          syncError: snapshot.cro.syncError,
          pendingMutationId: snapshot.cro.pendingMutationId ?? null,
        }
      : null,
    notes: snapshot.version === 2
      ? snapshot.notes.map((note) => ({
          clientNoteId: note.clientNoteId,
          body: note.body,
          createdAt: note.createdAt,
          mutationId: note.mutationId,
          syncState: note.syncState,
          syncError: note.syncError,
        }))
      : [],
  }
}
