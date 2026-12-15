import type {
  DuringCroDetailVm,
  DuringCroDraft,
  DuringCroPhotoKey,
  DuringLocalPhoto,
  DuringNoteVm,
  DuringObjectDetailShotVm,
  DuringObjectDetailVm,
  DuringObjectDraft,
  DuringObjectListItemVm,
  DuringShotKey,
  DuringWorkflowDraft,
} from './duringWorkflowTypes'
import type {
  PwaTaskWorkflow,
  PwaTaskWorkflowCroGas,
  PwaTaskWorkflowDuringExtraPhoto,
  PwaTaskWorkflowDuringObject,
} from './workflowTypes'
import { DEFAULT_DURING_WORKFLOW_COPY, type DuringWorkflowCopy } from './duringWorkflowCopy'

export type DuringOverviewVm = {
  todoItems: DuringObjectListItemVm[]
  doneItems: DuringObjectListItemVm[]
  croRow: {
    label: 'CRO'
    badge: 'CRO'
    done: boolean
  } | null
  canComplete: boolean
}

export const REQUIRED_SHOTS: ReadonlyArray<{ key: DuringShotKey; label: string }> = DEFAULT_DURING_WORKFLOW_COPY.requiredShots

export const CRO_PHOTOS: ReadonlyArray<{ key: DuringCroPhotoKey; label: string }> = DEFAULT_DURING_WORKFLOW_COPY.croPhotos

export function createEmptyDuringWorkflowDraft(): DuringWorkflowDraft {
  return {
    objects: {},
    cro: null,
    notes: [],
  }
}

export function createObjectDraft(objectId: string): DuringObjectDraft {
  return {
    objectId,
    name: '',
    isClientWarehouse: false,
    isMissingOnStore: false,
    completionMode: 'photos',
    cancellationReason: null,
    cancelledAt: null,
    cancelledByRole: null,
    isLocalOnly: true,
    syncState: 'local',
    syncError: null,
    pendingMutation: null,
    shots: {},
    extraPhotos: [],
  }
}

export function getRemoteObjects(workflow: PwaTaskWorkflow | null): PwaTaskWorkflowDuringObject[] {
  return workflow?.duringObjects ?? []
}

export function getRemoteCro(workflow: PwaTaskWorkflow | null): PwaTaskWorkflowCroGas {
  return workflow?.croGas ?? {
    required: true,
    status: 'pending_measurement',
    quantityKg: null,
    isBlockingDuringCompletion: true,
    blockingReason: null,
    photos: {
      nameplate: null,
      scaleWithCylinder: null,
    },
  }
}

export function isDuringWorkflowAvailable(workflow: PwaTaskWorkflow | null): boolean {
  return workflow?.workflowProgress.currentStep === 'during'
}

export function isObjectNameReady(name: string | null | undefined): boolean {
  return !!name?.trim()
}

export function hasObjectCapturedData(draft: DuringObjectDraft | null | undefined): boolean {
  if (!draft) {
    return false
  }

  return draft.completionMode === 'cancelled_with_reason'
    || Object.values(draft.shots).some(Boolean)
    || draft.extraPhotos.length > 0
}

export function isDiscardableEmptyObjectDraft(draft: DuringObjectDraft | null | undefined): boolean {
  if (!draft || !draft.isLocalOnly) {
    return false
  }

  return !isObjectNameReady(draft.name) && !hasObjectCapturedData(draft)
}

export function collectObjectBlobKeys(draft: DuringObjectDraft | null | undefined): string[] {
  if (!draft) {
    return []
  }

  return [
    ...Object.values(draft.shots).flatMap((photo) => (photo?.blobKey ? [photo.blobKey] : [])),
    ...draft.extraPhotos.flatMap((photo) => (photo.blobKey ? [photo.blobKey] : [])),
  ]
}

export function collectCroBlobKeys(draft: DuringCroDraft | null | undefined): string[] {
  if (!draft) {
    return []
  }

  return Object.values(draft.photos).flatMap((photo) => (photo?.blobKey ? [photo.blobKey] : []))
}

export function isDuringWorkflowDraftEmpty(draft: DuringWorkflowDraft): boolean {
  return Object.keys(draft.objects).length === 0 && !draft.cro && (draft.notes ?? []).length === 0
}

export function buildDuringNotes(workflow: PwaTaskWorkflow | null, draft: DuringWorkflowDraft): DuringNoteVm[] {
  const remoteNotes: DuringNoteVm[] = (workflow?.additionalNotes ?? []).map((note) => ({
    noteId: note.noteId,
    body: note.body,
    createdAt: note.createdAt,
    addedByRole: note.addedByRole,
    mutationId: note.mutationId,
    syncState: 'synced',
    syncError: null,
  }))
  const remoteMutationIds = new Set(remoteNotes.flatMap((note) => (note.mutationId ? [note.mutationId] : [])))
  const localNotes: DuringNoteVm[] = (draft.notes ?? [])
    .filter((note) => !remoteMutationIds.has(note.mutationId))
    .map((note) => ({
      noteId: note.clientNoteId,
      body: note.body,
      createdAt: note.createdAt,
      addedByRole: null,
      mutationId: note.mutationId,
      syncState: note.syncState,
      syncError: note.syncError,
    }))

  return [...remoteNotes, ...localNotes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function matchesRemoteExtraPhoto(remotePhoto: PwaTaskWorkflowDuringExtraPhoto, localPhoto: DuringLocalPhoto): boolean {
  if (localPhoto.mediaId && remotePhoto.mediaId === localPhoto.mediaId) {
    return true
  }

  return !!localPhoto.clientPhotoId && remotePhoto.clientMediaId === localPhoto.clientPhotoId
}

function getResolvedExtraPhotoPairs(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  draft: DuringObjectDraft | null,
) {
  const remoteExtras = remoteObject?.extraPhotos ?? []
  const unmatchedLocalExtras = [...(draft?.extraPhotos ?? [])]
  const remotePairs = remoteExtras.map((remotePhoto) => {
    const matchingLocalIndex = unmatchedLocalExtras.findIndex((localPhoto) => matchesRemoteExtraPhoto(remotePhoto, localPhoto))
    const localPhoto = matchingLocalIndex >= 0
      ? unmatchedLocalExtras.splice(matchingLocalIndex, 1)[0] ?? null
      : null

    return {
      remotePhoto,
      localPhoto,
    }
  })

  return {
    remotePairs,
    unmatchedLocalExtras,
  }
}

function shouldPreferDraftObjectIdentity(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  draft: DuringObjectDraft | null,
): boolean {
  if (!draft) {
    return false
  }

  if (!remoteObject || draft.isLocalOnly) {
    return true
  }

  return draft.syncState === 'local'
    || draft.syncState === 'syncing'
    || draft.syncState === 'queued'
    || draft.syncState === 'error'
}

function canDeleteObject(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  draft: DuringObjectDraft | null,
): boolean {
  if (remoteObject) {
    return remoteObject.createdByRole?.toLowerCase() === 'foreman'
  }

  return draft?.isLocalOnly === true
}

function resolveCancellation(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  draft: DuringObjectDraft | null,
) {
  if (remoteObject?.completionMode === 'cancelled_with_reason' && draft?.syncState === 'synced') {
    return {
      reason: remoteObject.cancellationReason ?? null,
      cancelledAt: remoteObject.cancelledAt ?? null,
      cancelledByRole: remoteObject.cancelledByRole ?? null,
    }
  }

  if (draft?.completionMode === 'cancelled_with_reason') {
    return {
      reason: draft.cancellationReason,
      cancelledAt: draft.cancelledAt,
      cancelledByRole: draft.cancelledByRole,
    }
  }

  if (remoteObject?.completionMode === 'cancelled_with_reason') {
    return {
      reason: remoteObject.cancellationReason ?? null,
      cancelledAt: remoteObject.cancelledAt ?? null,
      cancelledByRole: remoteObject.cancelledByRole ?? null,
    }
  }

  return null
}

function resolveObjectBadge(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  isClientWarehouse: boolean,
  isMissingOnStore: boolean,
  isCancelledWithReason: boolean,
  copy: DuringWorkflowCopy,
): string | null {
  if (isCancelledWithReason) {
    return copy.cancelledWithReasonBadge
  }

  if (isMissingOnStore) {
    return copy.missingOnStoreBadge
  }

  if (isClientWarehouse) {
    return copy.clientWarehouseBadge
  }

  return remoteObject?.tag?.trim() || null
}

export function mergeObject(
  remoteObject: PwaTaskWorkflowDuringObject | null,
  draft: DuringObjectDraft | null,
  copy: DuringWorkflowCopy = DEFAULT_DURING_WORKFLOW_COPY,
): DuringObjectDetailVm | null {
  if (!remoteObject && !draft) {
    return null
  }

  // Tombstone: a delete parked offline (queued/syncing) hides the object from the list while the
  // mutation replays. The draft entry is kept (so it persists + retries), but it is not shown.
  if (draft?.pendingMutation?.kind === 'delete' && (draft.syncState === 'queued' || draft.syncState === 'syncing')) {
    return null
  }

  const objectId = draft?.objectId ?? remoteObject!.objectId
  const resolvedDraftName = draft && (
    draft.isLocalOnly
    || draft.syncState === 'local'
    || draft.syncState === 'queued'
    || isObjectNameReady(draft.name)
  )
    ? draft.name
    : null
  const name = resolvedDraftName ?? remoteObject?.name ?? ''
  const isClientWarehouse = shouldPreferDraftObjectIdentity(remoteObject, draft)
    ? draft?.isClientWarehouse ?? false
    : remoteObject?.isClientWarehouse ?? false
  const isMissingOnStore = shouldPreferDraftObjectIdentity(remoteObject, draft)
    ? draft?.isMissingOnStore ?? false
    : remoteObject?.isMissingOnStore ?? false
  const cancellation = resolveCancellation(remoteObject, draft)
  const isCancelledWithReason = cancellation !== null
  const canCaptureRequiredShots = isObjectNameReady(name) && !isCancelledWithReason
  // `done` stays remote-confirmed (drives completion gating: list done + canComplete).
  // `captured` is local-first (a locally captured shot — queued/syncing/synced or remote
  // done, but not errored) and drives series navigation so the flow works offline without
  // waiting for the server to confirm the previous shot.
  const completedShotKeys = new Set<DuringShotKey>()
  const capturedShotKeys = new Set<DuringShotKey>()
  const baseRequiredShots: DuringObjectDetailShotVm[] = copy.requiredShots.map(({ key, label }) => {
    const localShot = draft?.shots[key]
    const remoteShot = remoteObject?.shots[key]
    const status: DuringObjectDetailShotVm['status']
      = remoteShot?.status === 'done'
        ? 'confirmed'
        : localShot?.syncState === 'error'
          ? 'error'
          : localShot
            ? 'pending'
            : 'missing'
    const done = status === 'confirmed'
    const captured = done || (!!localShot && localShot.syncState !== 'error')
    if (done) {
      completedShotKeys.add(key)
    }
    if (captured) {
      capturedShotKeys.add(key)
    }

    return {
      key,
      label,
      status,
      done,
      previewUrl: localShot?.previewUrl ?? remoteShot?.previewUrl ?? null,
      syncState: localShot?.syncState ?? (remoteShot?.status === 'done' ? 'done' : 'missing'),
      syncError: localShot?.syncError ?? null,
      interactionKind: 'locked',
    }
  })
  const firstMissingRequiredShotKey = isMissingOnStore || isCancelledWithReason
    ? null
    : copy.requiredShots.find(({ key }) => !capturedShotKeys.has(key))?.key ?? null
  const nextRequiredShotKey = canCaptureRequiredShots ? firstMissingRequiredShotKey : null
  const requiredShots: DuringObjectDetailShotVm[] = isMissingOnStore || isCancelledWithReason
    ? []
    : baseRequiredShots.map((shot) => ({
        ...shot,
        interactionKind: capturedShotKeys.has(shot.key)
          ? 'preview'
          : (nextRequiredShotKey === shot.key ? 'next' : 'locked'),
      }))
  const requiredCaptured = requiredShots.filter((shot) => capturedShotKeys.has(shot.key)).length
  const { remotePairs, unmatchedLocalExtras } = getResolvedExtraPhotoPairs(remoteObject, draft)
  const extraPhotos = [
    ...remotePairs.map(({ remotePhoto, localPhoto }, index) => ({
      id: remotePhoto.mediaId,
      label: copy.formatExtraPhotoLabel(index + 1),
      previewUrl: localPhoto?.previewUrl ?? remotePhoto.previewUrl,
      source: localPhoto ? 'local' as const : 'remote' as const,
      canReplace: !!localPhoto,
    })),
    ...unmatchedLocalExtras.map((photo, index) => ({
      id: photo.clientPhotoId,
      label: copy.formatExtraPhotoLabel(remotePairs.length + index + 1),
      previewUrl: photo.previewUrl,
      source: 'local' as const,
      canReplace: true,
    })),
  ]

  return {
    objectId,
    name,
    isClientWarehouse,
    isMissingOnStore,
    isCancelledWithReason,
    cancellationReason: cancellation?.reason ?? null,
    cancelledAt: cancellation?.cancelledAt ?? null,
    cancelledByRole: cancellation?.cancelledByRole ?? null,
    badge: resolveObjectBadge(remoteObject, isClientWarehouse, isMissingOnStore, isCancelledWithReason, copy),
    syncError: draft?.syncError ?? null,
    isLocalOnly: draft?.isLocalOnly ?? false,
    canCaptureRequiredShots: canCaptureRequiredShots && !isMissingOnStore && !isCancelledWithReason,
    nextRequiredShotKey,
    requiredCompleted: isMissingOnStore || isCancelledWithReason ? copy.requiredShots.length : requiredCaptured,
    requiredProgressLabel: isMissingOnStore || isCancelledWithReason ? `${copy.requiredShots.length}/${copy.requiredShots.length}` : `${requiredCaptured}/${copy.requiredShots.length}`,
    primaryAction: isMissingOnStore || isCancelledWithReason
      ? {
          kind: 'add-extra-photo',
          enabled: false,
          shotKey: null,
        }
      : firstMissingRequiredShotKey
      ? {
          kind: requiredCaptured === 0 ? 'start-required' : 'continue-required',
          enabled: canCaptureRequiredShots,
          shotKey: firstMissingRequiredShotKey,
        }
      : {
          kind: 'add-extra-photo',
          enabled: canCaptureRequiredShots,
          shotKey: null,
        },
    requiredShots,
    extraPhotos: isCancelledWithReason ? [] : extraPhotos,
    canAddExtraPhotos: !isMissingOnStore && !isCancelledWithReason && canCaptureRequiredShots && requiredShots.every((shot) => capturedShotKeys.has(shot.key)),
    canDelete: canDeleteObject(remoteObject, draft),
  }
}

export function buildObjectListItems(
  workflow: PwaTaskWorkflow | null,
  draft: DuringWorkflowDraft,
  copy: DuringWorkflowCopy = DEFAULT_DURING_WORKFLOW_COPY,
): DuringObjectListItemVm[] {
  const items: DuringObjectListItemVm[] = []
  const seenIds = new Set<string>()

  for (const remoteObject of getRemoteObjects(workflow)) {
    const merged = mergeObject(remoteObject, draft.objects[remoteObject.objectId] ?? null, copy)
    if (!merged) {
      continue
    }

    items.push({
      objectId: merged.objectId,
      name: merged.name,
      badge: merged.badge,
      isMissingOnStore: merged.isMissingOnStore,
      isCancelledWithReason: merged.isCancelledWithReason,
      done: merged.isMissingOnStore || merged.isCancelledWithReason || merged.requiredShots.every((shot) => shot.done),
      isLocalOnly: merged.isLocalOnly,
    })
    seenIds.add(remoteObject.objectId)
  }

  for (const localObject of Object.values(draft.objects)) {
    if (seenIds.has(localObject.objectId)) {
      continue
    }

    const merged = mergeObject(null, localObject, copy)
    if (!merged) {
      continue
    }

    items.push({
      objectId: merged.objectId,
      name: merged.name,
      badge: merged.badge,
      isMissingOnStore: merged.isMissingOnStore,
      isCancelledWithReason: merged.isCancelledWithReason,
      done: merged.isMissingOnStore || merged.isCancelledWithReason || merged.requiredShots.every((shot) => shot.done),
      isLocalOnly: true,
    })
  }

  return items
}

export function mergeCro(
  remoteCro: PwaTaskWorkflowCroGas,
  draft: DuringCroDraft | null,
  copy: DuringWorkflowCopy = DEFAULT_DURING_WORKFLOW_COPY,
): DuringCroDetailVm {
  const quantityKg = draft?.quantityKg ?? remoteCro.quantityKg ?? ''
  const status = draft?.status ?? remoteCro.status
  const photos = copy.croPhotos.map(({ key, label }) => {
    const localPhoto = draft?.photos[key]
    const remotePhoto = remoteCro.photos[key]
    const syncState: 'missing' | DuringLocalPhoto['syncState'] | 'done'
      = localPhoto?.syncState ?? (remotePhoto?.mediaId ? 'done' : 'missing')

    return {
      key,
      label,
      done: !!localPhoto?.previewUrl || !!localPhoto?.mediaId || !!remotePhoto?.mediaId,
      previewUrl: localPhoto?.previewUrl ?? remotePhoto?.previewUrl ?? null,
      syncState,
    }
  })

  return {
    required: remoteCro.required,
    status,
    quantityKg,
    hasAnyData: !!quantityKg.trim() || photos.some((photo) => photo.done),
    photos,
  }
}

export function isCroReadyForCompletion(cro: DuringCroDetailVm): boolean {
  return !cro.required || ['measured', 'deferred_to_coordinator', 'confirmed_by_coordinator'].includes(cro.status)
}

export function buildDuringOverview(
  workflow: PwaTaskWorkflow | null,
  draft: DuringWorkflowDraft,
  copy: DuringWorkflowCopy = DEFAULT_DURING_WORKFLOW_COPY,
): DuringOverviewVm {
  const items = buildObjectListItems(workflow, draft, copy)
  const todoItems = items.filter((item) => !item.done)
  const doneItems = items.filter((item) => item.done)
  const cro = mergeCro(getRemoteCro(workflow), draft.cro, copy)
  const croDone = isCroReadyForCompletion(cro)

  return {
    todoItems,
    doneItems,
    croRow: cro.required
      ? {
          label: 'CRO',
          badge: 'CRO',
          done: croDone,
        }
      : null,
    canComplete: todoItems.length === 0 && croDone,
  }
}

export function normalizeCroPhotoKeyForApi(key: DuringCroPhotoKey): string {
  return key === 'scaleWithCylinder' ? 'scale_with_cylinder' : 'nameplate'
}

export function toObjectPayload(remoteObject: PwaTaskWorkflowDuringObject | null, draft: DuringObjectDraft | null) {
  const cancellation = resolveCancellation(remoteObject, draft)
  if (cancellation) {
    return {
      objectId: draft?.objectId ?? remoteObject!.objectId,
      isMissingOnStore: false,
      completionMode: 'cancelled_with_reason' as const,
      cancellationReason: cancellation.reason,
      front: { clientPhotoId: null, mediaId: null },
      left: { clientPhotoId: null, mediaId: null },
      right: { clientPhotoId: null, mediaId: null },
      back: { clientPhotoId: null, mediaId: null },
      extraPhotos: [],
    }
  }

  const readShot = (key: DuringShotKey) => {
    const localShot = draft?.shots[key]
    const remoteShot = remoteObject?.shots[key]

    return {
      clientPhotoId: localShot?.clientPhotoId ?? remoteShot?.clientMediaId ?? null,
      mediaId: localShot?.mediaId ?? remoteShot?.mediaId ?? null,
    }
  }

  const { remotePairs, unmatchedLocalExtras } = getResolvedExtraPhotoPairs(remoteObject, draft)

  return {
    objectId: draft?.objectId ?? remoteObject!.objectId,
    isMissingOnStore: draft?.isMissingOnStore ?? remoteObject?.isMissingOnStore ?? false,
    front: readShot('front'),
    left: readShot('left'),
    right: readShot('right'),
    back: readShot('back'),
    extraPhotos: [
      ...remotePairs.map(({ remotePhoto }) => ({
        clientPhotoId: remotePhoto.clientMediaId,
        mediaId: remotePhoto.mediaId,
      })),
      ...unmatchedLocalExtras.map((photo) => ({
        clientPhotoId: photo.clientPhotoId,
        mediaId: photo.mediaId,
      })),
    ],
  }
}
