import { useCallback } from 'react'
import { ApiError } from '../../../shared/api/apiClient'
import { isBrowserOffline, isDuringNetworkFailure } from './duringWorkflowNetwork'
import { buildWorkflowMutationId, cancelDuringObject, deleteDuringObject, restoreDuringObject, upsertDuringObject, upsertDuringShot } from './workflowApi'
import { uploadCompletedDuringMedia } from './duringWorkflowMediaUpload'
import {
  collectObjectBlobKeys,
  createObjectDraft,
  isDiscardableEmptyObjectDraft,
  isObjectNameReady,
} from './duringWorkflowModel'
import { duringOfflineStore } from './workflowOfflineStore'
import type {
  DuringLocalPhoto,
  DuringObjectDraft,
  DuringShotKey,
  DuringWorkflowDraft,
} from './duringWorkflowTypes'

type PatchDraft = (updater: (current: DuringWorkflowDraft) => DuringWorkflowDraft) => void

type UseDuringWorkflowObjectActionsArgs = {
  ownerKey: string | null
  orderId: string | null | undefined
  readDraft: () => DuringWorkflowDraft
  readObjectIdentity: (objectId: string) => {
    name: string
    isClientWarehouse: boolean
    isMissingOnStore: boolean
    existsRemotely: boolean
  } | null
  readRemoteObjectIdentity: (objectId: string) => {
    name: string
    isClientWarehouse: boolean
    isMissingOnStore: boolean
    existsRemotely: boolean
  } | null
  patchDraft: PatchDraft
  refreshWorkflow: (options?: { force?: boolean }) => Promise<void>
  copy: {
    objectSaveError: string
    photoSaveError: string
    cancellationSaveError: string
    cancellationRestoreError: string
    deleteError: string
  }
}

type ObjectIdentitySnapshot = {
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  existsRemotely: boolean
}

const QUEUEABLE_SHOT_KEYS: DuringShotKey[] = ['front', 'right', 'left', 'back']

function buildShotClientPhotoId(objectId: string, shotKey: string) {
  return `during-${objectId}-${shotKey}-${crypto.randomUUID()}`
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

function getPhotoSaveErrorMessage(error: unknown, fallbackMessage: string): string {
  if (error instanceof ApiError && error.code === 'NETWORK_ERROR') {
    return fallbackMessage
  }

  if (error instanceof ApiError) {
    return fallbackMessage
  }

  if (error instanceof Error && error.message === 'Network error') {
    return fallbackMessage
  }

  return fallbackMessage
}

function isClientValidationError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 && error.code !== 'NETWORK_ERROR'
}

function getObjectIdentitySaveErrorMessage(error: unknown, fallbackMessage: string): string {
  if (isClientValidationError(error) && error.message.trim().length > 0) {
    return error.message
  }

  return fallbackMessage
}

function createObjectDraftBase(
  objectId: string,
  identity: ObjectIdentitySnapshot | null,
  currentObject: DuringWorkflowDraft['objects'][string] | undefined,
): DuringObjectDraft {
  if (currentObject) {
    if (identity?.existsRemotely === true && currentObject.isLocalOnly) {
      return {
        ...currentObject,
        isLocalOnly: false,
      }
    }

    return currentObject
  }

  return {
    ...createObjectDraft(objectId),
    name: identity?.name ?? '',
    isClientWarehouse: identity?.isClientWarehouse ?? false,
    isMissingOnStore: identity?.isMissingOnStore ?? false,
    isLocalOnly: identity?.existsRemotely ? false : true,
    syncState: identity?.existsRemotely ? 'synced' : 'local',
  }
}

function resolveObjectIdentitySnapshot(
  objectId: string,
  currentObjectDraft: DuringWorkflowDraft['objects'][string] | undefined,
  readObjectIdentity: UseDuringWorkflowObjectActionsArgs['readObjectIdentity'],
): ObjectIdentitySnapshot | null {
  return readObjectIdentity(objectId) ?? (
    currentObjectDraft
      ? {
          name: currentObjectDraft.name,
          isClientWarehouse: currentObjectDraft.isClientWarehouse,
          isMissingOnStore: currentObjectDraft.isMissingOnStore,
          existsRemotely: !currentObjectDraft.isLocalOnly,
        }
      : null
  )
}

function resolveReadyObjectIdentitySnapshot(
  objectId: string,
  currentObjectDraft: DuringWorkflowDraft['objects'][string] | undefined,
  readObjectIdentity: UseDuringWorkflowObjectActionsArgs['readObjectIdentity'],
): ObjectIdentitySnapshot | null {
  const objectIdentity = resolveObjectIdentitySnapshot(objectId, currentObjectDraft, readObjectIdentity)
  if (!isObjectNameReady(objectIdentity?.name)) {
    return null
  }

  return objectIdentity
}

export function useDuringWorkflowObjectActions({
  ownerKey,
  orderId,
  readDraft,
  readObjectIdentity,
  readRemoteObjectIdentity,
  patchDraft,
  refreshWorkflow,
  copy,
}: UseDuringWorkflowObjectActionsArgs) {
  const addObject = useCallback(() => {
    const objectId = `local-object-${crypto.randomUUID()}`
    patchDraft((current) => ({
      ...current,
      objects: {
        ...current.objects,
        [objectId]: createObjectDraft(objectId),
      },
    }))
    return objectId
  }, [patchDraft])

  const setObjectIdentityDraft = useCallback((objectId: string, input: { name: string; isClientWarehouse: boolean; isMissingOnStore?: boolean }) => {
    const identity = readObjectIdentity(objectId)

    patchDraft((current) => {
      const currentObject = createObjectDraftBase(objectId, identity, current.objects[objectId])
      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObject,
            name: input.name,
            isClientWarehouse: input.isClientWarehouse,
            isMissingOnStore: input.isMissingOnStore ?? currentObject.isMissingOnStore,
            syncState: 'local',
            syncError: null,
          },
        },
      }
    })
  }, [patchDraft, readObjectIdentity])

  const updateObjectIdentity = useCallback(async (
    objectId: string,
    input: { name: string; isClientWarehouse: boolean; isMissingOnStore?: boolean },
  ) => {
    const normalizedName = input.name.trim()
    const currentIdentity = readObjectIdentity(objectId)
    const isMissingOnStore = input.isMissingOnStore ?? currentIdentity?.isMissingOnStore ?? false
    setObjectIdentityDraft(objectId, input)

    if (!orderId || !normalizedName) {
      return
    }

    // Reuse a parked identity mutationId so an offline retry de-duplicates on the backend.
    const existingPending = readDraft().objects[objectId]?.pendingMutation
    const mutationId = existingPending?.kind === 'identity'
      ? existingPending.mutationId
      : buildWorkflowMutationId('during-object')
    patchDraft((current) => {
      const currentObject = current.objects[objectId]
      if (!currentObject) {
        return current
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObject,
            pendingMutation: { kind: 'identity', mutationId },
          },
        },
      }
    })

    try {
      await upsertDuringObject(orderId, {
        objectId,
        name: normalizedName,
        isClientWarehouse: input.isClientWarehouse,
        isMissingOnStore,
      }, mutationId)
      patchDraft((current) => {
        const currentObject = current.objects[objectId]
        if (!currentObject) {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              isLocalOnly: false,
              syncState: 'synced',
              syncError: null,
              pendingMutation: null,
            },
          },
        }
      })
      await refreshWorkflow({ force: true })
    } catch (error) {
      // Offline: park the edit as queued (keep the mutationId) so the online event replays it.
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => {
          const currentObject = current.objects[objectId]
          if (!currentObject) {
            return current
          }

          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: {
                ...currentObject,
                syncState: 'queued',
                syncError: null,
                pendingMutation: { kind: 'identity', mutationId },
              },
            },
          }
        })
        return
      }

      const message = getObjectIdentitySaveErrorMessage(error, copy.objectSaveError)
      const remoteIdentity = isClientValidationError(error)
        ? readRemoteObjectIdentity(objectId)
        : null
      patchDraft((current) => {
        const currentObject = current.objects[objectId]
        if (!currentObject) {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              name: remoteIdentity?.name ?? currentObject.name,
              isClientWarehouse: remoteIdentity?.isClientWarehouse ?? currentObject.isClientWarehouse,
              isMissingOnStore: remoteIdentity?.isMissingOnStore ?? currentObject.isMissingOnStore,
              isLocalOnly: remoteIdentity ? false : currentObject.isLocalOnly,
              syncState: 'error',
              syncError: message,
              pendingMutation: null,
            },
          },
        }
      })
    }
  }, [copy.objectSaveError, orderId, patchDraft, readDraft, readObjectIdentity, readRemoteObjectIdentity, refreshWorkflow, setObjectIdentityDraft])

  const discardObjectDraft = useCallback(async (objectId: string) => {
    const currentObject = readDraft().objects[objectId] ?? null
    if (!isDiscardableEmptyObjectDraft(currentObject)) {
      return
    }

    for (const blobKey of collectObjectBlobKeys(currentObject)) {
      if (ownerKey && orderId) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
      }
    }

    patchDraft((current) => {
      const nextObjects = { ...current.objects }
      delete nextObjects[objectId]
      return {
        ...current,
        objects: nextObjects,
      }
    })
  }, [orderId, ownerKey, patchDraft, readDraft])

  // Uploads one captured shot and reconciles the draft. On a network failure the shot is
  // parked as 'queued' (kept locally, retried on reconnect) instead of 'error', so the
  // foreman can keep shooting the series offline. Validation failures still surface as errors.
  const syncShotPhoto = useCallback(async (
    objectId: string,
    shotKey: DuringShotKey,
    file: File,
    objectIdentity: ObjectIdentitySnapshot,
    photo: DuringLocalPhoto,
  ): Promise<'synced' | 'queued'> => {
    if (!orderId) {
      return 'queued'
    }

    try {
      await upsertDuringObject(orderId, {
        objectId,
        name: objectIdentity.name.trim(),
        isClientWarehouse: objectIdentity.isClientWarehouse,
        isMissingOnStore: objectIdentity.isMissingOnStore,
      })
      const uploadedPhoto = await uploadCompletedDuringMedia(orderId, file, {
        clientPhotoId: photo.clientPhotoId,
        context: 'during',
        objectId,
        shotKey,
      })
      await upsertDuringShot(orderId, objectId, shotKey, uploadedPhoto)
      patchDraft((current) => {
        const currentObjectSnapshot = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObjectSnapshot,
              isLocalOnly: false,
              syncState: 'synced',
              syncError: null,
              shots: {
                ...currentObjectSnapshot.shots,
                [shotKey]: {
                  ...photo,
                  mediaId: uploadedPhoto.mediaId,
                  file: null,
                  contentType: uploadedPhoto.contentType,
                  syncState: 'synced',
                  syncError: null,
                },
              },
            },
          },
        }
      })
      await refreshWorkflow({ force: true })
      return 'synced'
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => {
          const currentObject = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: {
                ...currentObject,
                syncState: 'queued',
                syncError: null,
                shots: {
                  ...currentObject.shots,
                  [shotKey]: {
                    ...photo,
                    syncState: 'queued',
                    syncError: null,
                  },
                },
              },
            },
          }
        })
        return 'queued'
      }

      const message = getPhotoSaveErrorMessage(error, copy.photoSaveError)
      patchDraft((current) => {
        const currentObject = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              syncState: 'error',
              syncError: message,
              shots: {
                ...currentObject.shots,
                [shotKey]: {
                  ...photo,
                  syncState: 'error',
                  syncError: message,
                },
              },
            },
          },
        }
      })

      throw new Error(message)
    }
  }, [copy.photoSaveError, orderId, patchDraft, refreshWorkflow])

  const saveObjectShot = useCallback(async (objectId: string, shotKey: DuringShotKey, file: File) => {
    const currentObjectDraft = readDraft().objects[objectId]
    const objectIdentity = resolveReadyObjectIdentitySnapshot(objectId, currentObjectDraft, readObjectIdentity)
    if (!objectIdentity) {
      return
    }

    const optimisticPhoto = createLocalPhoto(file, buildShotClientPhotoId(objectId, shotKey))
    const replacedBlobKey = currentObjectDraft?.shots[shotKey]?.blobKey ?? null
    if (ownerKey && orderId && optimisticPhoto.blobKey) {
      await duringOfflineStore.writeBlob(ownerKey, orderId, optimisticPhoto.blobKey, file)
      if (replacedBlobKey && replacedBlobKey !== optimisticPhoto.blobKey) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, replacedBlobKey)
      }
    }

    patchDraft((current) => {
      const currentObject = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObject,
            syncState: 'syncing',
            syncError: null,
            shots: {
              ...currentObject.shots,
              [shotKey]: {
                ...optimisticPhoto,
                syncState: 'syncing',
              },
            },
          },
        },
      }
    })

    if (!orderId) {
      patchDraft((current) => {
        const currentObject = current.objects[objectId] ?? createObjectDraft(objectId)
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              shots: {
                ...currentObject.shots,
                [shotKey]: optimisticPhoto,
              },
            },
          },
        }
      })
      return
    }

    await syncShotPhoto(objectId, shotKey, file, objectIdentity, optimisticPhoto)
  }, [ownerKey, orderId, patchDraft, readDraft, readObjectIdentity, syncShotPhoto])

  // Re-sends shots parked as 'queued' (captured offline) once connectivity is back. Reads the
  // buffered blob from IndexedDB and reuses the same clientPhotoId so the server de-duplicates.
  const retryQueuedShots = useCallback(async (objectId: string) => {
    if (!orderId || !ownerKey || isBrowserOffline()) {
      return
    }

    const objectDraft = readDraft().objects[objectId]
    if (!objectDraft) {
      return
    }

    const objectIdentity = resolveReadyObjectIdentitySnapshot(objectId, objectDraft, readObjectIdentity)
    if (!objectIdentity) {
      return
    }

    for (const shotKey of QUEUEABLE_SHOT_KEYS) {
      const shot = objectDraft.shots[shotKey]
      if (!shot || shot.syncState !== 'queued' || !shot.blobKey) {
        continue
      }

      const blob = await duringOfflineStore.readBlob(ownerKey, orderId, shot.blobKey)
      if (!blob) {
        continue
      }

      const file = blob instanceof File
        ? blob
        : new File([blob], `${shot.clientPhotoId}.jpg`, { type: shot.contentType ?? 'image/jpeg' })

      patchDraft((current) => {
        const currentObject = current.objects[objectId]
        const currentShot = currentObject?.shots[shotKey]
        if (!currentObject || !currentShot || currentShot.syncState !== 'queued') {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              shots: {
                ...currentObject.shots,
                [shotKey]: { ...currentShot, syncState: 'syncing' },
              },
            },
          },
        }
      })

      try {
        await syncShotPhoto(objectId, shotKey, file, objectIdentity, { ...shot, syncState: 'syncing' })
      } catch {
        // Validation failures are already reflected in the draft; stop retrying this object.
        return
      }
    }
  }, [orderId, ownerKey, patchDraft, readDraft, readObjectIdentity, syncShotPhoto])

  // Re-sends a scalar object mutation (identity for now) parked offline as 'queued', reusing the
  const applyCancelledPatch = useCallback((
    objectId: string,
    normalizedReason: string,
    syncState: DuringObjectDraft['syncState'],
    pendingMutation: DuringObjectDraft['pendingMutation'],
  ) => {
    return (current: DuringWorkflowDraft): DuringWorkflowDraft => {
      const identity = readObjectIdentity(objectId)
      const currentObjectSnapshot = createObjectDraftBase(objectId, identity, current.objects[objectId])
      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObjectSnapshot,
            completionMode: 'cancelled_with_reason',
            cancellationReason: normalizedReason,
            cancelledAt: new Date().toISOString(),
            cancelledByRole: null,
            isMissingOnStore: false,
            isLocalOnly: false,
            syncState,
            syncError: null,
            pendingMutation,
            shots: {},
            extraPhotos: [],
          },
        },
      }
    }
  }, [readObjectIdentity])

  const applyRestoredPatch = useCallback((
    objectId: string,
    syncState: DuringObjectDraft['syncState'],
    pendingMutation: DuringObjectDraft['pendingMutation'],
  ) => {
    return (current: DuringWorkflowDraft): DuringWorkflowDraft => {
      const identity = readObjectIdentity(objectId)
      const currentObjectSnapshot = createObjectDraftBase(objectId, identity, current.objects[objectId])
      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObjectSnapshot,
            completionMode: 'photos',
            cancellationReason: null,
            cancelledAt: null,
            cancelledByRole: null,
            isLocalOnly: false,
            syncState,
            syncError: null,
            pendingMutation,
            shots: {},
            extraPhotos: [],
          },
        },
      }
    }
  }, [readObjectIdentity])

  const markObjectSyncing = useCallback((objectId: string) => {
    patchDraft((current) => {
      const currentObject = current.objects[objectId]
      if (!currentObject || currentObject.syncState !== 'queued') {
        return current
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: { ...currentObject, syncState: 'syncing' },
        },
      }
    })
  }, [patchDraft])

  const requeueObject = useCallback((objectId: string) => {
    patchDraft((current) => {
      const currentObject = current.objects[objectId]
      if (!currentObject) {
        return current
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: { ...currentObject, syncState: 'queued', syncError: null },
        },
      }
    })
  }, [patchDraft])

  const failObject = useCallback((objectId: string, message: string) => {
    patchDraft((current) => {
      const currentObject = current.objects[objectId]
      if (!currentObject) {
        return current
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: { ...currentObject, syncState: 'error', syncError: message, pendingMutation: null },
        },
      }
    })
  }, [patchDraft])

  // Re-sends a scalar object mutation parked offline as 'queued', reusing the stored mutationId so the
  // backend de-duplicates. Handles identity, cancel, restore and delete (tombstone).
  const retryQueuedObjectMutations = useCallback(async (objectId: string) => {
    if (!orderId || isBrowserOffline()) {
      return
    }

    const objectDraft = readDraft().objects[objectId]
    const pending = objectDraft?.pendingMutation
    if (!objectDraft || !pending || objectDraft.syncState !== 'queued') {
      return
    }

    if (pending.kind === 'cancel') {
      markObjectSyncing(objectId)
      try {
        await cancelDuringObject(orderId, objectId, { reason: pending.reason ?? '' }, pending.mutationId)
        patchDraft(applyCancelledPatch(objectId, pending.reason ?? '', 'synced', null))
        await refreshWorkflow({ force: true })
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          requeueObject(objectId)
          return
        }
        failObject(objectId, copy.cancellationSaveError)
      }
      return
    }

    if (pending.kind === 'restore') {
      markObjectSyncing(objectId)
      try {
        await restoreDuringObject(orderId, objectId, pending.mutationId)
        patchDraft(applyRestoredPatch(objectId, 'synced', null))
        await refreshWorkflow({ force: true })
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          requeueObject(objectId)
          return
        }
        failObject(objectId, copy.cancellationRestoreError)
      }
      return
    }

    if (pending.kind === 'delete') {
      markObjectSyncing(objectId)
      try {
        await deleteDuringObject(orderId, objectId, pending.mutationId)
        if (ownerKey) {
          for (const blobKey of collectObjectBlobKeys(objectDraft)) {
            await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
          }
        }
        patchDraft((current) => {
          const nextObjects = { ...current.objects }
          delete nextObjects[objectId]
          return { ...current, objects: nextObjects }
        })
        await refreshWorkflow({ force: true })
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          requeueObject(objectId)
          return
        }
        // A rejected delete un-tombstones the object (cleared pendingMutation makes it visible again).
        failObject(objectId, copy.deleteError)
      }
      return
    }

    if (pending.kind === 'identity') {
      const identity = resolveReadyObjectIdentitySnapshot(objectId, objectDraft, readObjectIdentity)
      if (!identity) {
        return
      }

      patchDraft((current) => {
        const currentObject = current.objects[objectId]
        if (!currentObject || currentObject.syncState !== 'queued') {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: { ...currentObject, syncState: 'syncing' },
          },
        }
      })

      try {
        await upsertDuringObject(orderId, {
          objectId,
          name: identity.name.trim(),
          isClientWarehouse: identity.isClientWarehouse,
          isMissingOnStore: identity.isMissingOnStore,
        }, pending.mutationId)
        patchDraft((current) => {
          const currentObject = current.objects[objectId]
          if (!currentObject) {
            return current
          }

          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: {
                ...currentObject,
                isLocalOnly: false,
                syncState: 'synced',
                syncError: null,
                pendingMutation: null,
              },
            },
          }
        })
        await refreshWorkflow({ force: true })
      } catch (error) {
        if (isDuringNetworkFailure(error)) {
          patchDraft((current) => {
            const currentObject = current.objects[objectId]
            if (!currentObject) {
              return current
            }

            return {
              ...current,
              objects: {
                ...current.objects,
                [objectId]: { ...currentObject, syncState: 'queued', syncError: null },
              },
            }
          })
          return
        }

        const message = getObjectIdentitySaveErrorMessage(error, copy.objectSaveError)
        patchDraft((current) => {
          const currentObject = current.objects[objectId]
          if (!currentObject) {
            return current
          }

          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: { ...currentObject, syncState: 'error', syncError: message, pendingMutation: null },
            },
          }
        })
      }
    }
  }, [applyCancelledPatch, applyRestoredPatch, copy.cancellationRestoreError, copy.cancellationSaveError, copy.deleteError, copy.objectSaveError, failObject, markObjectSyncing, orderId, ownerKey, patchDraft, readDraft, readObjectIdentity, refreshWorkflow, requeueObject])

  // Uploads one extra photo and reconciles the draft. On a network failure the photo is parked as
  // 'queued' (blob already buffered in IndexedDB) instead of throwing, so it retries on reconnect.
  const syncExtraPhoto = useCallback(async (
    objectId: string,
    objectIdentity: ObjectIdentitySnapshot,
    clientPhotoId: string,
    file: File,
  ): Promise<'synced' | 'queued'> => {
    if (!orderId) {
      return 'queued'
    }

    try {
      await upsertDuringObject(orderId, {
        objectId,
        name: objectIdentity.name.trim(),
        isClientWarehouse: objectIdentity.isClientWarehouse,
        isMissingOnStore: objectIdentity.isMissingOnStore,
      })
      const uploadedPhoto = await uploadCompletedDuringMedia(orderId, file, {
        clientPhotoId,
        context: 'during',
        objectId,
        shotKey: null,
      })
      patchDraft((current) => {
        const currentObjectSnapshot = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObjectSnapshot,
              isLocalOnly: false,
              extraPhotos: currentObjectSnapshot.extraPhotos.map((photo) => (
                photo.clientPhotoId === clientPhotoId
                  ? { ...photo, mediaId: uploadedPhoto.mediaId, file: null, syncState: 'synced', syncError: null }
                  : photo
              )),
            },
          },
        }
      })
      return 'synced'
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        patchDraft((current) => {
          const currentObjectSnapshot = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: {
                ...currentObjectSnapshot,
                extraPhotos: currentObjectSnapshot.extraPhotos.map((photo) => (
                  photo.clientPhotoId === clientPhotoId
                    ? { ...photo, syncState: 'queued', syncError: null }
                    : photo
                )),
              },
            },
          }
        })
        return 'queued'
      }

      const message = getPhotoSaveErrorMessage(error, copy.photoSaveError)
      patchDraft((current) => {
        const currentObjectSnapshot = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObjectSnapshot,
              extraPhotos: currentObjectSnapshot.extraPhotos.map((photo) => (
                photo.clientPhotoId === clientPhotoId
                  ? { ...photo, syncState: 'error', syncError: message }
                  : photo
              )),
            },
          },
        }
      })

      throw new Error(message)
    }
  }, [copy.photoSaveError, orderId, patchDraft])

  // Re-sends extra photos parked as 'queued' (captured offline) once connectivity is back. Reads the
  // buffered blob from IndexedDB and reuses the same clientPhotoId so the server de-duplicates.
  const retryQueuedExtraPhotos = useCallback(async (objectId: string) => {
    if (!orderId || !ownerKey || isBrowserOffline()) {
      return
    }

    const objectDraft = readDraft().objects[objectId]
    if (!objectDraft) {
      return
    }

    const objectIdentity = resolveReadyObjectIdentitySnapshot(objectId, objectDraft, readObjectIdentity)
    if (!objectIdentity) {
      return
    }

    for (const photo of objectDraft.extraPhotos) {
      if (photo.syncState !== 'queued' || !photo.blobKey) {
        continue
      }

      const blob = await duringOfflineStore.readBlob(ownerKey, orderId, photo.blobKey)
      if (!blob) {
        continue
      }

      const file = blob instanceof File
        ? blob
        : new File([blob], `${photo.clientPhotoId}.jpg`, { type: photo.contentType ?? 'image/jpeg' })

      patchDraft((current) => {
        const currentObject = current.objects[objectId]
        if (!currentObject) {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: {
              ...currentObject,
              extraPhotos: currentObject.extraPhotos.map((item) => (
                item.clientPhotoId === photo.clientPhotoId && item.syncState === 'queued'
                  ? { ...item, syncState: 'syncing' }
                  : item
              )),
            },
          },
        }
      })

      try {
        await syncExtraPhoto(objectId, objectIdentity, photo.clientPhotoId, file)
      } catch {
        // Validation failures are already reflected in the draft; stop retrying this object.
        return
      }
    }
  }, [orderId, ownerKey, patchDraft, readDraft, readObjectIdentity, syncExtraPhoto])

  const saveObjectExtraPhoto = useCallback(async (objectId: string, file: File, replacePhotoId?: string) => {
    const currentObjectDraft = readDraft().objects[objectId]
    const objectIdentity = resolveReadyObjectIdentitySnapshot(objectId, currentObjectDraft, readObjectIdentity)
    if (!objectIdentity) {
      return
    }

    const optimisticPhoto = createLocalPhoto(file, buildShotClientPhotoId(objectId, 'extra'))
    const replaceIndex = replacePhotoId
      ? (currentObjectDraft?.extraPhotos.findIndex((photo) => photo.clientPhotoId === replacePhotoId || photo.mediaId === replacePhotoId) ?? -1)
      : -1
    const replacedPhoto = replaceIndex >= 0 && currentObjectDraft ? currentObjectDraft.extraPhotos[replaceIndex] : null
    if (ownerKey && orderId && optimisticPhoto.blobKey) {
      await duringOfflineStore.writeBlob(ownerKey, orderId, optimisticPhoto.blobKey, file)
      if (replacedPhoto?.blobKey && replacedPhoto.blobKey !== optimisticPhoto.blobKey) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, replacedPhoto.blobKey)
      }
    }

    patchDraft((current) => {
      const currentObject = createObjectDraftBase(objectId, objectIdentity, current.objects[objectId])
      const nextExtraPhotos = [...currentObject.extraPhotos]
      if (replaceIndex >= 0) {
        nextExtraPhotos[replaceIndex] = optimisticPhoto
      } else {
        nextExtraPhotos.push(optimisticPhoto)
      }

      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...currentObject,
            extraPhotos: nextExtraPhotos,
          },
        },
      }
    })

    if (!orderId) {
      return
    }

    await syncExtraPhoto(objectId, objectIdentity, optimisticPhoto.clientPhotoId, file)
  }, [orderId, ownerKey, patchDraft, readDraft, readObjectIdentity, syncExtraPhoto])

  const cancelObjectWithReason = useCallback(async (objectId: string, reason: string) => {
    if (!orderId) {
      return
    }

    const normalizedReason = reason.trim()
    const existingPending = readDraft().objects[objectId]?.pendingMutation
    const mutationId = existingPending?.kind === 'cancel'
      ? existingPending.mutationId
      : buildWorkflowMutationId('during-object-cancel')

    // Local buffered blobs are dropped eagerly (IndexedDB op works offline) to avoid orphans once
    // the object is cancelled (cancellation discards all its media).
    const currentObject = readDraft().objects[objectId] ?? null
    if (ownerKey) {
      for (const blobKey of collectObjectBlobKeys(currentObject)) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
      }
    }

    try {
      await cancelDuringObject(orderId, objectId, { reason: normalizedReason }, mutationId)
      patchDraft(applyCancelledPatch(objectId, normalizedReason, 'synced', null))
      await refreshWorkflow({ force: true })
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        patchDraft(applyCancelledPatch(objectId, normalizedReason, 'queued', { kind: 'cancel', mutationId, reason: normalizedReason }))
        return
      }

      patchDraft((current) => {
        const target = current.objects[objectId]
        if (!target) {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: { ...target, syncState: 'error', syncError: copy.cancellationSaveError, pendingMutation: null },
          },
        }
      })
      throw new Error(copy.cancellationSaveError)
    }
  }, [applyCancelledPatch, copy.cancellationSaveError, orderId, ownerKey, patchDraft, readDraft, refreshWorkflow])

  const restoreCancelledObject = useCallback(async (objectId: string) => {
    if (!orderId) {
      return
    }

    const existingPending = readDraft().objects[objectId]?.pendingMutation
    const mutationId = existingPending?.kind === 'restore'
      ? existingPending.mutationId
      : buildWorkflowMutationId('during-object-restore')

    const currentObject = readDraft().objects[objectId] ?? null
    if (ownerKey) {
      for (const blobKey of collectObjectBlobKeys(currentObject)) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
      }
    }

    try {
      await restoreDuringObject(orderId, objectId, mutationId)
      patchDraft(applyRestoredPatch(objectId, 'synced', null))
      await refreshWorkflow({ force: true })
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        patchDraft(applyRestoredPatch(objectId, 'queued', { kind: 'restore', mutationId }))
        return
      }

      patchDraft((current) => {
        const target = current.objects[objectId]
        if (!target) {
          return current
        }

        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: { ...target, syncState: 'error', syncError: copy.cancellationRestoreError, pendingMutation: null },
          },
        }
      })
      throw new Error(copy.cancellationRestoreError)
    }
  }, [applyRestoredPatch, copy.cancellationRestoreError, orderId, ownerKey, patchDraft, readDraft, refreshWorkflow])

  const deleteObject = useCallback(async (objectId: string) => {
    const draft = readDraft().objects[objectId] ?? null
    const remoteIdentity = readRemoteObjectIdentity(objectId)
    const blobs = collectObjectBlobKeys(draft)

    if (draft && draft.isLocalOnly && !remoteIdentity) {
      // Never reached backend — drop locally without any API call (works offline).
      for (const blobKey of blobs) {
        if (ownerKey && orderId) {
          await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
        }
      }
      patchDraft((current) => {
        const nextObjects = { ...current.objects }
        delete nextObjects[objectId]
        return { ...current, objects: nextObjects }
      })
      return
    }

    if (!orderId) {
      throw new Error(copy.deleteError)
    }

    const existingPending = draft?.pendingMutation
    const mutationId = existingPending?.kind === 'delete'
      ? existingPending.mutationId
      : buildWorkflowMutationId('during-object-delete')

    try {
      await deleteDuringObject(orderId, objectId, mutationId)
    } catch (error) {
      if (isDuringNetworkFailure(error)) {
        // Offline: park a delete tombstone (hidden from the list) so it replays on reconnect.
        patchDraft((current) => {
          const existing = current.objects[objectId] ?? createObjectDraft(objectId)
          return {
            ...current,
            objects: {
              ...current.objects,
              [objectId]: {
                ...existing,
                isLocalOnly: false,
                syncState: 'queued',
                syncError: null,
                pendingMutation: { kind: 'delete', mutationId },
              },
            },
          }
        })
        return
      }

      throw new Error(copy.deleteError)
    }

    for (const blobKey of blobs) {
      if (ownerKey) {
        await duringOfflineStore.deleteBlob(ownerKey, orderId, blobKey)
      }
    }
    patchDraft((current) => {
      const nextObjects = { ...current.objects }
      delete nextObjects[objectId]
      return { ...current, objects: nextObjects }
    })
    await refreshWorkflow({ force: true })
  }, [copy.deleteError, orderId, ownerKey, patchDraft, readDraft, readRemoteObjectIdentity, refreshWorkflow])

  return {
    addObject,
    setObjectIdentityDraft,
    updateObjectIdentity,
    discardObjectDraft,
    saveObjectShot,
    saveObjectExtraPhoto,
    cancelObjectWithReason,
    restoreCancelledObject,
    deleteObject,
    retryQueuedShots,
    retryQueuedObjectMutations,
    retryQueuedExtraPhotos,
  }
}
