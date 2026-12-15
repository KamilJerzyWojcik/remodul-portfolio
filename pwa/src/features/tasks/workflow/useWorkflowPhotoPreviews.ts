import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { isAbortError, isSessionLossApiError } from '../../../shared/api/apiClient'
import { downloadForemanMediaPreview } from './workflowApi'
import { buildAfterWorkSessionScope, buildStartWorkOwnerKey, buildStartWorkSessionScope } from './workflowOwnerScope'
import { startWorkOfflineStore } from './workflowOfflineStore'

type PhotoEvidencePreviewFlow = 'before' | 'after'

type PreviewItem = {
  previewId?: string
  mediaId?: string | null
  remoteMediaId?: string | null
  blobKey?: string | null
  contentType?: string | null
  previewUrl?: string | null
}

function revokeOwnedPreviewUrls(previewUrls: Record<string, string>) {
  for (const value of Object.values(previewUrls)) {
    URL.revokeObjectURL(value)
  }
}

function isInlinePreviewUrl(previewUrl?: string | null): previewUrl is string {
  return !!previewUrl && (previewUrl.startsWith('data:') || previewUrl.startsWith('blob:'))
}

function buildPreviewFingerprint(items: PreviewItem[]): string {
  return JSON.stringify(
    items.map((item) => [
      item.previewId ?? item.mediaId ?? item.remoteMediaId ?? null,
      item.blobKey ?? null,
      item.remoteMediaId ?? item.mediaId ?? null,
      item.contentType ?? null,
      item.previewUrl ?? null,
    ]),
  )
}

export function useWorkflowPhotoPreviews(
  orderId: string | null | undefined,
  items: PreviewItem[],
  flowId: PhotoEvidencePreviewFlow = 'before',
) {
  const { session, handleConfirmedSessionLoss } = useAuth()
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const ownedPreviewUrlsRef = useRef<Record<string, string>>({})
  const ownerKey = buildStartWorkOwnerKey(session)
  const scopeKey = ownerKey && orderId
    ? (flowId === 'after'
        ? buildAfterWorkSessionScope(ownerKey, orderId)
        : buildStartWorkSessionScope(ownerKey, orderId))
    : null
  const key = useMemo(
    () => buildPreviewFingerprint(items),
    [items],
  )

  useEffect(() => {
    function replacePreviewUrls(nextPreviewUrls: Record<string, string>, nextOwnedPreviewUrls: Record<string, string>) {
      revokeOwnedPreviewUrls(ownedPreviewUrlsRef.current)
      ownedPreviewUrlsRef.current = nextOwnedPreviewUrls
      setPreviewUrls(nextPreviewUrls)
    }

    if (items.length === 0) {
      replacePreviewUrls({}, {})
      return
    }

    const normalizedItems = items.map((item) => ({
      previewId: item.previewId ?? item.mediaId ?? item.remoteMediaId ?? '',
      remoteMediaId: item.remoteMediaId ?? item.mediaId ?? null,
      blobKey: item.blobKey ?? null,
      contentType: item.contentType ?? null,
      previewUrl: item.previewUrl ?? null,
    }))

    const inlineEntries = normalizedItems
      .flatMap((item) => (isInlinePreviewUrl(item.previewUrl) ? [[item.previewId, item.previewUrl] as const] : []))
    const inlinePreviewUrls = Object.fromEntries(inlineEntries)
    const remainingItems = normalizedItems.filter((item) => !inlinePreviewUrls[item.previewId])

    if (remainingItems.length === 0) {
      replacePreviewUrls(inlinePreviewUrls, {})
      return
    }

    let cancelled = false

    Promise.allSettled(
      remainingItems.map(async (item) => {
        if (item.blobKey && scopeKey) {
          const blob = await startWorkOfflineStore.readBlob(scopeKey, item.blobKey)
          if (blob) {
            return [item.previewId, URL.createObjectURL(blob)] as const
          }
        }

        if (!orderId || !item.remoteMediaId) {
          return null
        }

        const preview = await downloadForemanMediaPreview(orderId, item.remoteMediaId, item.contentType)
        return [item.previewId, URL.createObjectURL(preview.blob)] as const
      }),
    ).then((results) => {
      const successfulEntries = results.flatMap((result) => (
        result.status === 'fulfilled' && result.value
          ? [result.value]
          : []
      ))
      const hasSessionLoss = results.some((result) => (
        result.status === 'rejected'
        && !isAbortError(result.reason)
        && isSessionLossApiError(result.reason)
      ))

      if (cancelled) {
        for (const [, objectUrl] of successfulEntries) {
          URL.revokeObjectURL(objectUrl)
        }
        return
      }

      if (hasSessionLoss) {
        handleConfirmedSessionLoss('generic')
      }

      const ownedPreviewUrls = Object.fromEntries(successfulEntries)
      replacePreviewUrls(
        {
          ...inlinePreviewUrls,
          ...ownedPreviewUrls,
        },
        ownedPreviewUrls,
      )
    })

    return () => {
      cancelled = true
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is a full fingerprint of `items`, so using it avoids redundant preview refetches.
  }, [handleConfirmedSessionLoss, key, orderId, scopeKey])

  useEffect(() => {
    return () => {
      revokeOwnedPreviewUrls(ownedPreviewUrlsRef.current)
    }
  }, [])

  return previewUrls
}
