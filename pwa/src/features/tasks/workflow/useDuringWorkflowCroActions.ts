import { useCallback } from 'react'
import { buildWorkflowMutationId, clearDuringCroGas, saveDuringCroGas } from './workflowApi'
import { isBrowserOffline, isDuringNetworkFailure } from './duringWorkflowNetwork'
import { uploadCompletedDuringMedia } from './duringWorkflowMediaUpload'
import {
  collectCroBlobKeys,
  getRemoteCro,
  mergeCro,
  normalizeCroPhotoKeyForApi,
} from './duringWorkflowModel'
import { duringOfflineStore } from './workflowOfflineStore'
import type {
  DuringCroDraft,
  DuringCroPhotoKey,
  DuringLocalPhoto,
  DuringWorkflowDraft,
} from './duringWorkflowTypes'
import type { PwaTaskWorkflow, PwaTaskWorkflowCroGas, PwaTaskWorkflowCroGasPhoto } from './workflowTypes'

type PatchDraft = (updater: (current: DuringWorkflowDraft) => DuringWorkflowDraft) => void

type UseDuringWorkflowCroActionsArgs = {
  ownerKey: string | null
  orderId: string | null | undefined
  workflow: PwaTaskWorkflow | null
  readDraft: () => DuringWorkflowDraft
  patchDraft: PatchDraft
  refreshWorkflow: (options?: { force?: boolean }) => Promise<void>
  copy: {
    croSaveError: string
    delegateError: string
    photoSaveError: string
  }
}

const CRO_PHOTO_KEYS: DuringCroPhotoKey[] = ['nameplate', 'scaleWithCylinder']

function buildCroClientPhotoId(photoKey: string) {
  return `during-cro-${photoKey}-${crypto.randomUUID()}`
}

function createLocalPhoto(file: File, clientPhotoId: string): DuringLocalPhoto {
  return {
    clientPhotoId,
    blobKey: `blob-${clientPhotoId}`,
    previewUrl: URL.createObjectURL(file),
    file,
    mediaId: null,
    contentType: file.type || 'image/jpeg',
    syncState: 'local',
    syncError: null,
    completedAt: new Date().toISOString(),
  }
}

function createEmptyCroDraft(): DuringCroDraft {
  return {
    status: 'pending_measurement',
    quantityKg: '',
    photos: {},
    syncState: 'idle',
    syncError: null,
    pendingMutationId: null,
  }
}

function toCroPhotoPayload(
  localPhoto: DuringLocalPhoto | undefined,
  remotePhoto: PwaTaskWorkflowCroGasPhoto | null | undefined,
) {
  if (localPhoto?.mediaId) {
    return {
      clientPhotoId: localPhoto.clientPhotoId,
      mediaId: localPhoto.mediaId,
    }
  }

  if (remotePhoto?.mediaId) {
    return {
      clientPhotoId: remotePhoto.clientMediaId ?? remotePhoto.mediaId,
      mediaId: remotePhoto.mediaId,
    }
  }

  return null
}

function buildCroSnapshotPayload(nextCro: DuringCroDraft, remoteCro: PwaTaskWorkflowCroGas) {
  return {
    quantityKg: nextCro.quantityKg.trim() || null,
    nameplate: toCroPhotoPayload(nextCro.photos.nameplate, remoteCro.photos.nameplate),
    scaleWithCylinder: toCroPhotoPayload(nextCro.photos.scaleWithCylinder, remoteCro.photos.scaleWithCylinder),
  }
}

function getCroSnapshotStatus(payload: ReturnType<typeof buildCroSnapshotPayload>): DuringCroDraft['status'] {
  return payload.quantityKg && payload.nameplate && payload.scaleWithCylinder
    ? 'measured'
    : 'pending_measurement'
}

export function useDuringWorkflowCroActions({
  ownerKey,
  orderId,
  workflow,
  readDraft,
  patchDraft,
  refreshWorkflow,
  copy,
}: UseDuringWorkflowCroActionsArgs) {
  const syncCroSnapshot = useCallback(async (nextCro: DuringCroDraft) => {
    if (!orderId) {
      return
    }

    const payload = buildCroSnapshotPayload(nextCro, getRemoteCro(workflow))
    if (!payload.quantityKg && !payload.nameplate && !payload.scaleWithCylinder) {
      return
    }
    const status = getCroSnapshotStatus(payload)
    // Reuse a parked CRO mutationId so an offline retry de-duplicates on the backend.
    const mutationId = nextCro.pendingMutationId ?? buildWorkflowMutationId('during-cro')

    patchDraft((current) => ({
      ...current,
      cro: {
        ...nextCro,
        status,
        syncState: 'syncing',
        syncError: null,
        pendingMutationId: mutationId,
      },
    }))

    try {
      await saveDuringCroGas(orderId, {
        mode: 'measured',
        quantityKg: payload.quantityKg,
        nameplate: payload.nameplate,
        scaleWithCylinder: payload.scaleWithCylinder,
      }, mutationId)
      patchDraft((current) => ({
        ...current,
        cro: current.cro
          ? {
              ...current.cro,
              status,
              syncState: 'synced',
              syncError: null,
              pendingMutationId: null,
            }
          : current.cro,
      }))
      await refreshWorkflow({ force: true })
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => ({
          ...current,
          cro: current.cro
            ? {
                ...current.cro,
                status,
                syncState: 'queued',
                syncError: null,
                pendingMutationId: mutationId,
              }
            : current.cro,
        }))
        return
      }

      const message = error instanceof Error && error.message && error.message !== 'Network error'
        ? error.message
        : copy.croSaveError
      patchDraft((current) => ({
        ...current,
        cro: current.cro
          ? {
              ...current.cro,
              syncState: 'error',
              syncError: message,
            }
          : current.cro,
      }))
    }
  }, [copy.croSaveError, orderId, patchDraft, refreshWorkflow, workflow])

  const setCroQuantity = useCallback(async (value: string) => {
    const currentCro = readDraft().cro ?? createEmptyCroDraft()
    const nextCro: DuringCroDraft = {
      ...currentCro,
      status: 'pending_measurement',
      quantityKg: value,
      syncError: null,
    }
    patchDraft((current) => ({
      ...current,
      cro: nextCro,
    }))
    await syncCroSnapshot(nextCro)
  }, [patchDraft, readDraft, syncCroSnapshot])

  const saveCroPhoto = useCallback(async (photoKey: DuringCroPhotoKey, file: File) => {
    const optimisticPhoto = createLocalPhoto(file, buildCroClientPhotoId(photoKey))
    const replacedBlobKey = readDraft().cro?.photos[photoKey]?.blobKey ?? null
    if (ownerKey && orderId && optimisticPhoto.blobKey) {
      await duringOfflineStore.writeBlob(ownerKey, orderId, optimisticPhoto.blobKey, file)
      if (replacedBlobKey && replacedBlobKey !== optimisticPhoto.blobKey) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, replacedBlobKey)
      }
    }

    const currentCro = readDraft().cro ?? createEmptyCroDraft()
    const optimisticCro: DuringCroDraft = {
      ...currentCro,
      status: 'pending_measurement',
      photos: {
        ...currentCro.photos,
        [photoKey]: {
          ...optimisticPhoto,
          syncState: 'syncing',
        },
      },
      syncState: 'syncing',
      syncError: null,
    }
    patchDraft((current) => ({
      ...current,
      cro: optimisticCro,
    }))

    if (!orderId) {
      patchDraft((current) => ({
        ...current,
        cro: {
          ...optimisticCro,
          photos: {
            ...optimisticCro.photos,
            [photoKey]: optimisticPhoto,
          },
          syncState: 'idle',
        },
      }))
      return
    }

    try {
      const uploadedPhoto = await uploadCompletedDuringMedia(orderId, file, {
        clientPhotoId: optimisticPhoto.clientPhotoId,
        context: 'during_cro',
        shotKey: normalizeCroPhotoKeyForApi(photoKey),
      })
      const nextCro: DuringCroDraft = {
        ...optimisticCro,
        photos: {
          ...optimisticCro.photos,
          [photoKey]: {
            ...optimisticPhoto,
            mediaId: uploadedPhoto.mediaId,
            file: null,
            syncState: 'synced',
          },
        },
        syncState: 'idle',
      }
      patchDraft((current) => ({
        ...current,
        cro: nextCro,
      }))
      await syncCroSnapshot(nextCro)
    } catch (error) {
      // Offline: park the photo (blob already buffered in IndexedDB) so it retries on reconnect.
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => ({
          ...current,
          cro: current.cro
            ? {
                ...current.cro,
                syncState: 'queued',
                syncError: null,
                photos: {
                  ...current.cro.photos,
                  [photoKey]: {
                    ...optimisticPhoto,
                    syncState: 'queued',
                    syncError: null,
                  },
                },
              }
            : current.cro,
        }))
        return
      }

      const message = error instanceof Error && error.message && error.message !== 'Network error'
        ? error.message
        : copy.photoSaveError
      patchDraft((current) => ({
        ...current,
        cro: current.cro
          ? {
              ...current.cro,
              syncState: 'error',
              syncError: message,
              photos: {
                ...current.cro.photos,
                [photoKey]: {
                  ...optimisticPhoto,
                  syncState: 'error',
                  syncError: message,
                },
              },
            }
          : current.cro,
      }))
    }
  }, [copy.photoSaveError, orderId, ownerKey, patchDraft, readDraft, syncCroSnapshot])

  const delegateCroToCoordinator = useCallback(async () => {
    if (!orderId) {
      throw new Error(copy.delegateError)
    }

    const currentDraft = readDraft()
    const currentCro = mergeCro(getRemoteCro(workflow), currentDraft.cro)
    const hasDataToClear = currentCro.hasAnyData
    const existingMutationId = currentDraft.cro?.pendingMutationId
    const mutationId = existingMutationId ?? buildWorkflowMutationId('during-cro-delegate')

    // Buffered blobs are dropped eagerly (IndexedDB op works offline) since delegation discards CRO media.
    for (const blobKey of collectCroBlobKeys(currentDraft.cro)) {
      if (ownerKey) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
      }
    }

    try {
      if (hasDataToClear) {
        await clearDuringCroGas(orderId, `${mutationId}-clear`)
      }
      await saveDuringCroGas(orderId, {
        mode: 'deferred_to_coordinator',
      }, mutationId)
      patchDraft((current) => ({
        ...current,
        cro: {
          status: 'deferred_to_coordinator',
          quantityKg: '',
          photos: {},
          syncState: 'synced',
          syncError: null,
          pendingMutationId: null,
        },
      }))
      await refreshWorkflow({ force: true })
    } catch (error) {
      // Offline: park the delegation (optimistic deferred state) so it replays on reconnect.
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => ({
          ...current,
          cro: {
            status: 'deferred_to_coordinator',
            quantityKg: '',
            photos: {},
            syncState: 'queued',
            syncError: null,
            pendingMutationId: mutationId,
          },
        }))
        return
      }

      throw new Error(copy.delegateError)
    }
  }, [copy.delegateError, orderId, ownerKey, patchDraft, readDraft, refreshWorkflow, workflow])

  // Re-sends CRO mutations parked offline once connectivity is back: queued photos first (reusing
  // clientPhotoId), then the measurement snapshot or the delegation (reusing pendingMutationId).
  const retryQueuedCro = useCallback(async () => {
    if (!orderId || !ownerKey || isBrowserOffline()) {
      return
    }

    const cro = readDraft().cro
    if (!cro || cro.syncState !== 'queued') {
      return
    }

    if (cro.status === 'deferred_to_coordinator') {
      const mutationId = cro.pendingMutationId ?? buildWorkflowMutationId('during-cro-delegate')
      patchDraft((current) => (current.cro ? { ...current, cro: { ...current.cro, syncState: 'syncing' } } : current))
      try {
        await clearDuringCroGas(orderId, `${mutationId}-clear`)
        await saveDuringCroGas(orderId, { mode: 'deferred_to_coordinator' }, mutationId)
        patchDraft((current) => ({
          ...current,
          cro: {
            status: 'deferred_to_coordinator',
            quantityKg: '',
            photos: {},
            syncState: 'synced',
            syncError: null,
            pendingMutationId: null,
          },
        }))
        await refreshWorkflow({ force: true })
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          patchDraft((current) => (current.cro ? { ...current, cro: { ...current.cro, syncState: 'queued' } } : current))
          return
        }
        patchDraft((current) => (current.cro ? { ...current, cro: { ...current.cro, syncState: 'error', syncError: copy.delegateError } } : current))
      }
      return
    }

    // Claim the CRO (queued -> syncing) so the reconnect effect cannot fire a second concurrent retry
    // while photos are still uploading.
    patchDraft((current) => (current.cro && current.cro.syncState === 'queued'
      ? { ...current, cro: { ...current.cro, syncState: 'syncing' } }
      : current))

    // Re-upload queued measurement photos before replaying the snapshot.
    for (const key of CRO_PHOTO_KEYS) {
      const photo = cro.photos[key]
      if (!photo || photo.syncState !== 'queued' || !photo.blobKey) {
        continue
      }

      const blob = await duringOfflineStore.readBlob(ownerKey, orderId, photo.blobKey)
      if (!blob) {
        continue
      }

      const file = blob instanceof File
        ? blob
        : new File([blob], `${photo.clientPhotoId}.jpg`, { type: photo.contentType ?? 'image/jpeg' })

      try {
        const uploaded = await uploadCompletedDuringMedia(orderId, file, {
          clientPhotoId: photo.clientPhotoId,
          context: 'during_cro',
          shotKey: normalizeCroPhotoKeyForApi(key),
        })
        patchDraft((current) => (current.cro
          ? {
              ...current,
              cro: {
                ...current.cro,
                photos: {
                  ...current.cro.photos,
                  [key]: { ...current.cro.photos[key]!, mediaId: uploaded.mediaId, file: null, syncState: 'synced', syncError: null },
                },
              },
            }
          : current))
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          // Still offline — re-park as queued so the next reconnect retries.
          patchDraft((current) => (current.cro ? { ...current, cro: { ...current.cro, syncState: 'queued' } } : current))
          return
        }
        patchDraft((current) => (current.cro
          ? {
              ...current,
              cro: {
                ...current.cro,
                syncState: 'error',
                syncError: copy.photoSaveError,
                photos: {
                  ...current.cro.photos,
                  [key]: { ...current.cro.photos[key]!, syncState: 'error', syncError: copy.photoSaveError },
                },
              },
            }
          : current))
        return
      }
    }

    // Photos are uploaded; replay the measurement snapshot (claimed as 'syncing' above).
    const refreshed = readDraft().cro
    if (refreshed) {
      await syncCroSnapshot(refreshed)
    }
  }, [copy.delegateError, copy.photoSaveError, orderId, ownerKey, patchDraft, readDraft, refreshWorkflow, syncCroSnapshot])

  const resumeCroMeasurement = useCallback(async () => {
    patchDraft((current) => ({
      ...current,
      cro: {
        ...(current.cro ?? createEmptyCroDraft()),
        status: 'pending_measurement',
      },
    }))
  }, [patchDraft])

  return {
    setCroQuantity,
    saveCroPhoto,
    delegateCroToCoordinator,
    resumeCroMeasurement,
    retryQueuedCro,
  }
}
