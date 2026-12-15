import type {
  PhotoStepRequiredSlotId,
  PwaTaskWorkflowPhoto,
  StartWorkEditorTarget,
  StartWorkPhotoEntry,
  StartWorkPhotoTags,
  StartWorkPhotoVm,
  StartWorkRemotePhotoSeed,
  StartWorkRequiredSlotVm,
  StartWorkSessionSnapshotV2,
} from '../workflowTypes'

export type PhotoEvidenceRequiredSlot<SlotId extends PhotoStepRequiredSlotId> = {
  slotId: SlotId
  label: string
  helper: string
}

export type PhotoEvidenceCopy = {
  formatExtraLabel: (index: number) => string
}

export type PhotoEvidenceRemoteLayout<SlotId extends PhotoStepRequiredSlotId> = {
  requiredSlots: Record<SlotId, StartWorkRemotePhotoSeed | null>
  extras: StartWorkRemotePhotoSeed[]
}

function createPhotoTags(photo: PwaTaskWorkflowPhoto): StartWorkPhotoTags {
  return {
    mainTag: photo.tagKind && photo.tagValue ? { kind: photo.tagKind, value: photo.tagValue } : null,
    additionalTags: photo.additionalTags ?? [],
  }
}

function createRemoteSeed<SlotId extends PhotoStepRequiredSlotId>(
  photo: PwaTaskWorkflowPhoto,
  slotId: SlotId | 'extra',
): StartWorkRemotePhotoSeed {
  return {
    entryId: slotId === 'extra' ? `extra:remote:${photo.mediaId}` : `slot:${slotId}`,
    kind: slotId === 'extra' ? 'extra' : 'required',
    slotId,
    mediaId: photo.mediaId,
    clientMediaId: photo.clientMediaId,
    contentType: photo.contentType,
    previewUrl: photo.previewUrl,
    tags: createPhotoTags(photo),
  }
}

function createEmptyRemoteLayout<SlotId extends PhotoStepRequiredSlotId>(
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<SlotId>>,
): PhotoEvidenceRemoteLayout<SlotId> {
  const slots = Object.fromEntries(requiredSlots.map((slot) => [slot.slotId, null])) as Record<
    SlotId,
    StartWorkRemotePhotoSeed | null
  >

  return {
    requiredSlots: slots,
    extras: [],
  }
}

function fillNextMissingRequiredSlot<SlotId extends PhotoStepRequiredSlotId>(
  layout: PhotoEvidenceRemoteLayout<SlotId>,
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<SlotId>>,
  photo: PwaTaskWorkflowPhoto,
): boolean {
  for (const slot of requiredSlots) {
    if (!layout.requiredSlots[slot.slotId]) {
      layout.requiredSlots[slot.slotId] = createRemoteSeed(photo, slot.slotId)
      return true
    }
  }

  return false
}

export function arrangePhotoEvidenceRemotePhotos<SlotId extends PhotoStepRequiredSlotId>(
  photos: PwaTaskWorkflowPhoto[],
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<SlotId>>,
  inferSlotId: (clientMediaId: string | null) => SlotId | 'extra' | null,
): PhotoEvidenceRemoteLayout<SlotId> {
  const layout = createEmptyRemoteLayout(requiredSlots)
  const requiredSlotIds = new Set(requiredSlots.map((slot) => slot.slotId))

  for (const photo of photos) {
    const slotId = inferSlotId(photo.clientMediaId)

    if (slotId && slotId !== 'extra' && requiredSlotIds.has(slotId)) {
      layout.requiredSlots[slotId] = createRemoteSeed(photo, slotId)
      continue
    }

    if (slotId === 'extra') {
      layout.extras.push(createRemoteSeed(photo, 'extra'))
      continue
    }

    if (!fillNextMissingRequiredSlot(layout, requiredSlots, photo)) {
      layout.extras.push(createRemoteSeed(photo, 'extra'))
    }
  }

  return layout
}

export function findPhotoEvidenceRemoteSeed<SlotId extends PhotoStepRequiredSlotId>(
  layout: PhotoEvidenceRemoteLayout<SlotId>,
  target: StartWorkEditorTarget | { targetType: 'slot' | 'extra'; targetId: string },
): StartWorkRemotePhotoSeed | null {
  if (target.targetType === 'slot') {
    return layout.requiredSlots[target.targetId as SlotId] ?? null
  }

  return layout.extras.find((seed) => seed.entryId === target.targetId) ?? null
}

function toLocalPhotoVm(
  entry: StartWorkPhotoEntry,
  label: string,
  remoteSeed?: StartWorkRemotePhotoSeed | null,
): StartWorkPhotoVm {
  return {
    entryId: entry.entryId,
    mediaId: entry.remoteMediaId ?? entry.clientMediaId,
    clientMediaId: entry.clientMediaId,
    slotId: entry.slotId,
    replaceTargetMediaId: entry.replaceTargetMediaId,
    blobKey: entry.blobKey,
    previewUrl: remoteSeed?.previewUrl ?? null,
    contentType: remoteSeed?.contentType ?? null,
    alt: label,
    mainTag: entry.tags.mainTag,
    additionalTags: entry.tags.additionalTags,
    syncState: entry.syncState,
    syncError: entry.lastError,
  }
}

function toRemotePhotoVm(seed: StartWorkRemotePhotoSeed, label: string): StartWorkPhotoVm {
  return {
    entryId: seed.entryId,
    mediaId: seed.mediaId,
    clientMediaId: seed.clientMediaId,
    slotId: seed.slotId,
    replaceTargetMediaId: seed.mediaId,
    blobKey: null,
    previewUrl: seed.previewUrl,
    contentType: seed.contentType,
    alt: label,
    mainTag: seed.tags.mainTag,
    additionalTags: seed.tags.additionalTags,
    syncState: 'synced',
    syncError: null,
  }
}

export function buildPhotoEvidenceRequiredSlots<SlotId extends PhotoStepRequiredSlotId>(
  layout: PhotoEvidenceRemoteLayout<SlotId>,
  localSnapshot: StartWorkSessionSnapshotV2,
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<SlotId>>,
): StartWorkRequiredSlotVm[] {
  return requiredSlots.map((slot) => {
    const localEntry = localSnapshot.entries.find((entry) => entry.entryId === `slot:${slot.slotId}`)
    const remoteSeed = layout.requiredSlots[slot.slotId]

    return {
      slotId: slot.slotId,
      label: slot.label,
      helper: slot.helper,
      status: 'pending',
      photo: localEntry
        ? toLocalPhotoVm(localEntry, slot.label, remoteSeed)
        : (remoteSeed ? toRemotePhotoVm(remoteSeed, slot.label) : null),
    }
  })
}

export function buildPhotoEvidenceExtraPhotos<SlotId extends PhotoStepRequiredSlotId>(
  layout: PhotoEvidenceRemoteLayout<SlotId>,
  localSnapshot: StartWorkSessionSnapshotV2,
  copy: PhotoEvidenceCopy,
): StartWorkPhotoVm[] {
  const photos: StartWorkPhotoVm[] = []
  const localEntries = localSnapshot.entries.filter((entry) => entry.slotId === 'extra')
  const shadowedRemoteIds = new Set<string>()

  for (const entry of localEntries) {
    const remoteSeed = layout.extras.find((seed) => seed.entryId === entry.entryId || seed.mediaId === entry.remoteMediaId)
    if (remoteSeed) {
      shadowedRemoteIds.add(remoteSeed.mediaId)
    }

    photos.push(toLocalPhotoVm(entry, copy.formatExtraLabel(photos.length + 1), remoteSeed))
  }

  for (const remoteSeed of layout.extras) {
    if (shadowedRemoteIds.has(remoteSeed.mediaId)) {
      continue
    }

    photos.push(toRemotePhotoVm(remoteSeed, copy.formatExtraLabel(photos.length + 1)))
  }

  return photos
}

export function countPhotoEvidenceRequiredCompleted(requiredSlots: StartWorkRequiredSlotVm[]): number {
  return requiredSlots.filter((slot) => !!slot.photo).length
}

export function hasPhotoEvidenceEntryErrors(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return localSnapshot.entries.some((entry) => entry.syncState === 'error')
}

export function hasQueuedPhotoEvidenceEntryWork(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return localSnapshot.entries.some((entry) => entry.syncAction !== null)
}
