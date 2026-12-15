import { useEffect, useState } from 'react'
import { hydrateDuringWorkflowDraft, serializeDuringWorkflowDraft } from './duringWorkflowSnapshot'
import { isDuringWorkflowDraftEmpty } from './duringWorkflowModel'
import { duringOfflineStore } from './workflowOfflineStore'
import type { DuringWorkflowDraft } from './duringWorkflowTypes'

type DuringWorkflowStoreHandle = {
  update: (updater: (current: DuringWorkflowDraft) => DuringWorkflowDraft) => void
}

type UseDuringWorkflowPersistenceArgs = {
  ownerKey: string | null
  orderId: string | null | undefined
  store: DuringWorkflowStoreHandle | null
  draft: DuringWorkflowDraft
}

async function readPreviewUrls(ownerKey: string, orderId: string, draft: Awaited<ReturnType<typeof duringOfflineStore.readSnapshot>>) {
  const previewUrls = new Map<string, string>()

  if (!draft) {
    return previewUrls
  }

  const blobKeys = [
    ...Object.values(draft.objects).flatMap((objectSnapshot) => (
      [
        ...Object.values(objectSnapshot.shots).flatMap((photo) => (photo?.blobKey ? [photo.blobKey] : [])),
        ...objectSnapshot.extraPhotos.flatMap((photo) => (photo?.blobKey ? [photo.blobKey] : [])),
      ]
    )),
    ...Object.values(draft.cro?.photos ?? {}).flatMap((photo) => (photo?.blobKey ? [photo.blobKey] : [])),
  ]

  for (const blobKey of blobKeys) {
    const blob = await duringOfflineStore.readBlob(ownerKey, orderId, blobKey)
    if (blob) {
      previewUrls.set(blobKey, URL.createObjectURL(blob))
    }
  }

  return previewUrls
}

export function useDuringWorkflowPersistence({
  ownerKey,
  orderId,
  store,
  draft,
}: UseDuringWorkflowPersistenceArgs): { isRestoreComplete: boolean } {
  const [isRestoreComplete, setIsRestoreComplete] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function restoreDraft() {
      setIsRestoreComplete(false)

      if (!ownerKey || !orderId || !store) {
        setIsRestoreComplete(true)
        return
      }

      const snapshot = await duringOfflineStore.readSnapshot(ownerKey, orderId)
      if (!snapshot) {
        setIsRestoreComplete(true)
        return
      }

      const previewUrls = await readPreviewUrls(ownerKey, orderId, snapshot)
      if (cancelled) {
        for (const previewUrl of previewUrls.values()) {
          URL.revokeObjectURL(previewUrl)
        }
        return
      }

      store.update(() => hydrateDuringWorkflowDraft(snapshot, (blobKey) => (
        blobKey ? (previewUrls.get(blobKey) ?? null) : null
      )))
      setIsRestoreComplete(true)
    }

    void restoreDraft()

    return () => {
      cancelled = true
    }
  }, [orderId, ownerKey, store])

  useEffect(() => {
    if (!isRestoreComplete || !ownerKey || !orderId) {
      return
    }

    if (isDuringWorkflowDraftEmpty(draft)) {
      void duringOfflineStore.deleteSnapshot(ownerKey, orderId)
      void duringOfflineStore.deleteScopeBlobs(ownerKey, orderId)
      return
    }

    void duringOfflineStore.writeSnapshot(ownerKey, orderId, serializeDuringWorkflowDraft(draft))
  }, [draft, isRestoreComplete, orderId, ownerKey])

  return { isRestoreComplete }
}
