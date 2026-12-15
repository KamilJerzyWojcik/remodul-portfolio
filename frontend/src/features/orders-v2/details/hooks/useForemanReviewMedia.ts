import { useEffect, useMemo, useRef, useState } from 'react'
import { useAbortableEffect } from '../../../../shared/hooks/useAbortableEffect'
import { isApiError } from '../../../auth/authErrors'
import * as ordersV2Api from '../../ordersV2Api'

type OrdersV2ForemanReviewMediaApi = Pick<
  typeof ordersV2Api,
  'downloadOrderV2ForemanMediaPreview' | 'decideOrderV2ForemanBeforeDecision'
>

function revokeObjectUrls(previewUrls: Record<string, string>) {
  for (const objectUrl of Object.values(previewUrls)) {
    URL.revokeObjectURL(objectUrl)
  }
}

export function useForemanReviewMedia({
  orderId,
  isCoordinator,
  foremanWorkflow,
  refreshForemanWorkflow,
  api = ordersV2Api,
}: {  orderId: string
  isCoordinator: boolean
  foremanWorkflow: ordersV2Api.OrdersV2ForemanWorkflow | null
  refreshForemanWorkflow: () => Promise<unknown>
  api?: OrdersV2ForemanReviewMediaApi
}) {
  const [error, setError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const previewUrlsRef = useRef<Record<string, string>>({})
  const apiRef = useRef(api)
  apiRef.current = api
  const activeForemanWorkflow = foremanWorkflow?.orderId === orderId ? foremanWorkflow : null

  const beforeReviewItems = useMemo(
    () => (activeForemanWorkflow?.mediaSummary?.latest ?? []).filter((item) => item.context === 'before'),
    [activeForemanWorkflow],
  )
  const beforeReviewItemsKey = useMemo(
    () => beforeReviewItems.map((item) => `${item.mediaId}:${item.contentType ?? ''}`).join('|'),
    [beforeReviewItems],
  )
  const selectedMedia = useMemo(
    () => beforeReviewItems.find((item) => item.mediaId === selectedMediaId) ?? null,
    [beforeReviewItems, selectedMediaId],
  )

  useEffect(() => {
    setError(null)
    setSelectedMediaId(null)
  }, [orderId])

  useEffect(() => {
    if (!selectedMediaId) return
    if (beforeReviewItems.some((item) => item.mediaId === selectedMediaId)) return
    setSelectedMediaId(null)
  }, [beforeReviewItems, selectedMediaId])

  useEffect(() => {
    return () => {
      revokeObjectUrls(previewUrlsRef.current)
    }
  }, [])

  useAbortableEffect((signal) => {
    if (!orderId || !isCoordinator || beforeReviewItems.length === 0) {
      revokeObjectUrls(previewUrlsRef.current)
      previewUrlsRef.current = {}
      setPreviewUrls({})
      return
    }

    Promise.all(
      beforeReviewItems.map(async (item) => {
        const preview = await apiRef.current.downloadOrderV2ForemanMediaPreview(
          orderId,
          item.mediaId,
          item.contentType,
        )
        return [item.mediaId, URL.createObjectURL(preview.blob)] as const
      }),
    )
      .then((entries) => {
        if (signal.aborted) {
          for (const [, objectUrl] of entries) {
            URL.revokeObjectURL(objectUrl)
          }
          return
        }

        revokeObjectUrls(previewUrlsRef.current)
        const nextUrls = Object.fromEntries(entries)
        previewUrlsRef.current = nextUrls
        setPreviewUrls(nextUrls)
      })
      .catch(() => {
        if (signal.aborted) return
        revokeObjectUrls(previewUrlsRef.current)
        previewUrlsRef.current = {}
        setPreviewUrls({})
      })
  }, [beforeReviewItemsKey, isCoordinator, orderId])

  async function confirmBeforeReview() {
    if (!orderId) return

    setIsConfirming(true)
    setError(null)

    try {
      await apiRef.current.decideOrderV2ForemanBeforeDecision(orderId, {
        decision: 'approved',
        note: '',
      })
      await refreshForemanWorkflow()
    } catch (err: unknown) {
      setError(isApiError(err) ? err.code ?? 'UNKNOWN_ERROR' : 'UNKNOWN_ERROR')
    } finally {
      setIsConfirming(false)
    }
  }

  return {
    beforeReviewItems,
    previewUrls,
    selectedMedia,
    isConfirming,
    error,
    selectMedia(mediaId: string) {
      setSelectedMediaId(mediaId)
    },
    confirmBeforeReview,
  }
}
