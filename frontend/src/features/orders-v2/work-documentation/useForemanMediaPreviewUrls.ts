import { useEffect, useMemo, useRef, useState } from 'react'
import { useAbortableEffect } from '../../../shared/hooks/useAbortableEffect'
import * as ordersV2Api from '../ordersV2Api'

type ForemanMediaPreviewUrlsApi = Pick<
  typeof ordersV2Api,
  'downloadOrderV2ForemanMediaPreview' | 'downloadOrderV2ProtectedPreview'
>

export type ForemanMediaPreviewSource = {
  id: string
  mediaId?: string | null
  previewPath?: string | null
  contentType?: string | null
}

function revokeObjectUrls(previewUrls: Record<string, string>) {
  for (const objectUrl of Object.values(previewUrls)) {
    URL.revokeObjectURL(objectUrl)
  }
}

export function useForemanMediaPreviewUrls({
  orderId,
  items,
  enabled = true,
  api = ordersV2Api,
}: {  orderId: string
  items: ForemanMediaPreviewSource[]
  enabled?: boolean
  api?: ForemanMediaPreviewUrlsApi
}) {
  const [isLoading, setIsLoading] = useState(false)
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const previewUrlsRef = useRef<Record<string, string>>({})

  const uniqueItems = useMemo(() => {
    const byId = new Map<string, ForemanMediaPreviewSource>()
    for (const item of items) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item)
      }
    }

    return Array.from(byId.values())
  }, [items])
  const itemsKey = useMemo(
    () =>
      uniqueItems
        .map((item) => `${item.id}:${item.mediaId ?? ''}:${item.previewPath ?? ''}:${item.contentType ?? ''}`)
        .join('|'),
    [uniqueItems],
  )

  useEffect(() => {
    return () => {
      revokeObjectUrls(previewUrlsRef.current)
    }
  }, [])

  useAbortableEffect((signal) => {
    if (!enabled || !orderId || uniqueItems.length === 0) {
      revokeObjectUrls(previewUrlsRef.current)
      previewUrlsRef.current = {}
      setPreviewUrls({})
      setIsLoading(false)
      return
    }

    setIsLoading(true)

    ;(async () => {
      const downloads = await Promise.allSettled(
        uniqueItems.map(async (item) => {
          const preview = item.previewPath
            ? await api.downloadOrderV2ProtectedPreview(item.previewPath, item.contentType)
            : item.mediaId
              ? await api.downloadOrderV2ForemanMediaPreview(
                orderId,
                item.mediaId,
                item.contentType,
              )
              : null

          if (!preview) {
            throw new Error('Missing preview source')
          }

          return [item.id, URL.createObjectURL(preview.blob)] as const
        }),
      )

      const nextUrls: Record<string, string> = {}
      const createdObjectUrls: string[] = []
      for (const result of downloads) {
        if (result.status !== 'fulfilled') {
          continue
        }

        const [itemId, objectUrl] = result.value
        createdObjectUrls.push(objectUrl)
        nextUrls[itemId] = objectUrl
      }

      if (signal.aborted) {
        for (const objectUrl of createdObjectUrls) {
          URL.revokeObjectURL(objectUrl)
        }
        return
      }

      revokeObjectUrls(previewUrlsRef.current)
      previewUrlsRef.current = nextUrls
      setPreviewUrls(nextUrls)
      setIsLoading(false)
    })().catch(() => {
      if (signal.aborted) {
        return
      }

      revokeObjectUrls(previewUrlsRef.current)
      previewUrlsRef.current = {}
      setPreviewUrls({})
      setIsLoading(false)
    })
  }, [api, enabled, itemsKey, orderId])

  return {
    previewUrls,
    isLoading,
  }
}
