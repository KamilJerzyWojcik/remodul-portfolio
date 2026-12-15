import { useEffect, useState } from 'react'
import {
  hydrateWarehousemanReceiptDraft,
  isWarehousemanReceiptDraftEmpty,
  serializeWarehousemanReceiptDraft,
  type WarehousemanReceiptDraft,
  type WarehousemanReceiptSnapshot,
} from './warehousemanReceiptDraft'
import { warehousemanReceiptOfflineStore } from './warehousemanReceiptOfflineStore'

type WarehousemanReceiptStoreHandle = {
  update: (updater: (current: WarehousemanReceiptDraft) => WarehousemanReceiptDraft) => void
}

type UseWarehousemanReceiptPersistenceArgs = {
  ownerKey: string | null
  orderId: string | null | undefined
  store: WarehousemanReceiptStoreHandle | null
  draft: WarehousemanReceiptDraft
}

async function readPreviewUrls(
  ownerKey: string,
  orderId: string,
  snapshot: WarehousemanReceiptSnapshot | null,
) {
  const previewUrls = new Map<string, string>()

  if (!snapshot) {
    return previewUrls
  }

  const blobKeys = Object.values(snapshot.objects).flatMap((object) => (
    Object.values(object.slots).flatMap((slot) => (slot?.blobKey ? [slot.blobKey] : []))
  ))

  for (const blobKey of blobKeys) {
    const blob = await warehousemanReceiptOfflineStore.readBlob(ownerKey, orderId, blobKey)
    if (blob) {
      previewUrls.set(blobKey, URL.createObjectURL(blob))
    }
  }

  return previewUrls
}

export function useWarehousemanReceiptPersistence({
  ownerKey,
  orderId,
  store,
  draft,
}: UseWarehousemanReceiptPersistenceArgs): { isRestoreComplete: boolean } {
  const [isRestoreComplete, setIsRestoreComplete] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function restoreDraft() {
      setIsRestoreComplete(false)

      if (!ownerKey || !orderId || !store) {
        setIsRestoreComplete(true)
        return
      }

      const snapshot = await warehousemanReceiptOfflineStore.readSnapshot(ownerKey, orderId)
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

      store.update(() => hydrateWarehousemanReceiptDraft(snapshot, (blobKey) => (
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

    if (isWarehousemanReceiptDraftEmpty(draft)) {
      void warehousemanReceiptOfflineStore.deleteSnapshot(ownerKey, orderId)
      void warehousemanReceiptOfflineStore.deleteScopeBlobs(ownerKey, orderId)
      return
    }

    void warehousemanReceiptOfflineStore.writeSnapshot(ownerKey, orderId, serializeWarehousemanReceiptDraft(draft))
  }, [draft, isRestoreComplete, orderId, ownerKey])

  return { isRestoreComplete }
}
