import { ApiError, apiFetch, apiRequest, buildApiErrorFromResponse } from '../../../shared/api/apiClient'
import type { PwaTaskWorkflow, PwaTaskWorkflowPhotoTag, StartWorkPhotoTags } from './workflowTypes'

type InitForemanMediaResponse = {
  mediaId: string
}

export type PwaWarehouseDeliveryObjectCatalogItem = {
  name: string
  defaultQuantity: number
}

type InitForemanMediaRequest = {
  clientMediaId: string
  context: 'before' | 'during' | 'during_cro' | 'after'
  objectId: string | null
  shotKey: string | null
  mime: string
  size: number
  sha256: string | null
  mutationId: string
}

export function buildWorkflowMutationId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function detectPreviewImageContentType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (
    bytes.length >= 12
    && bytes[0] === 0x52
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x46
    && bytes[8] === 0x57
    && bytes[9] === 0x45
    && bytes[10] === 0x42
    && bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  return null
}

function normalizePreviewContentType(responseContentType: string | null, fallbackContentType: string | null | undefined, bytes: Uint8Array): string {
  const normalizedResponse = responseContentType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  const normalizedFallback = fallbackContentType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  const detected = detectPreviewImageContentType(bytes)

  if (detected) {
    return detected
  }

  if (normalizedResponse.startsWith('image/')) {
    return normalizedResponse
  }

  if (normalizedFallback.startsWith('image/')) {
    return normalizedFallback
  }

  return normalizedResponse || normalizedFallback || 'application/octet-stream'
}

function toTagPayload(tag: PwaTaskWorkflowPhotoTag) {
  return {
    kind: tag.kind,
    value: tag.value,
  }
}

export async function getForemanWorkflow(orderId: string, signal?: AbortSignal): Promise<PwaTaskWorkflow | null> {
  try {
    return await apiRequest<PwaTaskWorkflow>(`/api/orders-v2/orders/${orderId}/foreman-workflow`, {
      method: 'GET',
      signal,
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }

    throw error
  }
}

export async function listWarehouseDeliveryObjectCatalog(
  signal?: AbortSignal,
): Promise<PwaWarehouseDeliveryObjectCatalogItem[]> {
  return await apiRequest<PwaWarehouseDeliveryObjectCatalogItem[]>('/api/orders-v2/warehouse-delivery-object-catalog', {
    method: 'GET',
    signal,
  })
}

export async function startBeforeWorkflow(orderId: string,
  mutationId: string = `before-start-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/start`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
    }),
  })
}

export async function submitBeforeWorkflow(orderId: string,
  clientMediaIds: string[],
  mutationId: string = `before-submit-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/submit`, {
    method: 'POST',
    body: JSON.stringify({
      activeClientMediaIds: clientMediaIds,
      mutationId,
    }),
  })
}

export async function submitAfterWorkflow(orderId: string,
  clientMediaIds: string[],
  mutationId: string = `after-submit-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/submit`, {
    method: 'POST',
    body: JSON.stringify({
      activeClientMediaIds: clientMediaIds,
      mutationId,
    }),
  })
}

export async function finalizeAfterWorkflow(orderId: string,
  mutationId: string = `after-finalize-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/finalize`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
    }),
  })
}

export async function initForemanMedia(orderId: string, payload: InitForemanMediaRequest): Promise<InitForemanMediaResponse> {
  return apiRequest<InitForemanMediaResponse>(`/api/orders-v2/orders/${orderId}/foreman-media/init`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function initBeforeMedia(orderId: string, payload: InitForemanMediaRequest): Promise<InitForemanMediaResponse> {
  return await initForemanMedia(orderId, payload)
}

export async function uploadForemanMediaContent(orderId: string, mediaId: string, blob: Blob): Promise<void> {
  const response = await apiFetch(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/content`, {
    method: 'PUT',
    headers: {
      'Content-Type': blob.type || 'application/octet-stream',
    },
    body: blob,
  })

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `Failed to upload media content: ${response.status}`)
  }
}

type CompleteForemanMediaInput = {
  clientMediaId: string
  tags?: StartWorkPhotoTags | null
}

export async function completeForemanMediaUpload(orderId: string,
  mediaId: string,
  input: CompleteForemanMediaInput,
  mutationId: string = buildWorkflowMutationId('foreman-media-complete'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/complete`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
      tagKind: input.tags?.mainTag?.kind ?? null,
      tagValue: input.tags?.mainTag?.value ?? null,
      additionalTags: input.tags?.additionalTags.map(toTagPayload) ?? [],
    }),
  })
}

export async function completeBeforeMedia(orderId: string,
  mediaId: string,
  input: {
    clientMediaId: string
    tags: StartWorkPhotoTags
  },
  mutationId: string = `before-complete-${input.clientMediaId}`,
): Promise<void> {
  await completeForemanMediaUpload(orderId, mediaId, input, mutationId)
}

type CompleteForemanMediaReplacementInput = {
  clientMediaId: string
  replaceTargetMediaId: string
  tags?: StartWorkPhotoTags | null
}

export async function completeForemanMediaReplacement(orderId: string,
  mediaId: string,
  input: CompleteForemanMediaReplacementInput,
  mutationId: string = buildWorkflowMutationId('foreman-media-replace'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/complete-replacement`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
      replacementMediaId: input.replaceTargetMediaId,
      tagKind: input.tags?.mainTag?.kind ?? null,
      tagValue: input.tags?.mainTag?.value ?? null,
      additionalTags: input.tags?.additionalTags.map(toTagPayload) ?? [],
    }),
  })
}

export async function completeBeforeMediaReplacement(orderId: string,
  mediaId: string,
  input: {
    clientMediaId: string
    replaceTargetMediaId: string
    tags: StartWorkPhotoTags
  },
  mutationId: string = `before-complete-${input.clientMediaId}`,
): Promise<void> {
  await completeForemanMediaReplacement(orderId, mediaId, input, mutationId)
}

export async function updateForemanMediaTags(orderId: string,
  mediaId: string,
  mainTag: PwaTaskWorkflowPhotoTag | null,
  additionalTags: PwaTaskWorkflowPhotoTag[],
  mutationId: string = buildWorkflowMutationId('foreman-media-tags'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/tags`, {
    method: 'PUT',
    body: JSON.stringify({
      mutationId,
      tagKind: mainTag?.kind ?? null,
      tagValue: mainTag?.value ?? null,
      additionalTags: additionalTags.map(toTagPayload),
    }),
  })
}

export async function updateBeforeMediaTags(orderId: string,
  mediaId: string,
  mainTag: PwaTaskWorkflowPhotoTag | null,
  additionalTags: PwaTaskWorkflowPhotoTag[],
  mutationId: string = `before-tags-${crypto.randomUUID()}`,
): Promise<void> {
  await updateForemanMediaTags(orderId, mediaId, mainTag, additionalTags, mutationId)
}

export async function archiveBeforeMedia(orderId: string,
  mediaId: string,
  replacementMediaId: string,
  mutationId: string = `before-archive-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/archive`, {
    method: 'POST',
    body: JSON.stringify({
      reason: 'replaced',
      replacementMediaId,
      mutationId,
    }),
  })
}

export async function upsertDuringObject(orderId: string,
  input: {
    objectId: string
    name: string
    isClientWarehouse: boolean
    isMissingOnStore?: boolean
  },
  mutationId: string = buildWorkflowMutationId('during-object'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects`, {
    method: 'POST',
    body: JSON.stringify({
      objectId: input.objectId,
      name: input.name,
      isClientWarehouse: input.isClientWarehouse,
      isMissingOnStore: input.isMissingOnStore ?? false,
      mutationId,
    }),
  })
}

export async function cancelDuringObject(orderId: string,
  objectId: string,
  input: {
    reason: string
  },
  mutationId: string = buildWorkflowMutationId('during-object-cancel'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({
      reason: input.reason,
      mutationId,
    }),
  })
}

export async function restoreDuringObject(orderId: string,
  objectId: string,
  mutationId: string = buildWorkflowMutationId('during-object-restore'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}/restore`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
    }),
  })
}

export async function deleteDuringObject(orderId: string,
  objectId: string,
  mutationId: string = buildWorkflowMutationId('during-object-delete'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}`, {
    method: 'DELETE',
    body: JSON.stringify({
      mutationId,
    }),
  })
}

export async function upsertDuringShot(orderId: string,
  objectId: string,
  shotKey: string,
  input: {
    clientPhotoId: string
    mediaId: string
  },
  mutationId: string = buildWorkflowMutationId('during-shot'),
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}/shots/${shotKey}`, {
    method: 'PUT',
    body: JSON.stringify({
      clientPhotoId: input.clientPhotoId,
      mediaId: input.mediaId,
      mutationId,
    }),
  })
}

export async function saveDuringCroGas(orderId: string,
  input: {
    mode: 'measured' | 'deferred_to_coordinator'
    quantityKg?: string | null
    nameplate?: { clientPhotoId: string; mediaId: string } | null
    scaleWithCylinder?: { clientPhotoId: string; mediaId: string } | null
  },
  mutationId: string = `during-cro-${input.mode}-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/cro`, {
    method: 'POST',
    body: JSON.stringify({
      mode: input.mode,
      quantityKg: input.quantityKg ?? null,
      nameplate: input.nameplate ?? null,
      scaleWithCylinder: input.scaleWithCylinder ?? null,
      mutationId,
    }),
  })
}

export async function clearDuringCroGas(orderId: string,
  mutationId: string = `during-cro-clear-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/cro/clear`, {
    method: 'POST',
    body: JSON.stringify({
      mutationId,
    }),
  })
}

export async function addForemanAdditionalNote(orderId: string,
  input: {
    body: string
    mutationId: string
  },
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/notes`, {
    method: 'POST',
    body: JSON.stringify({
      body: input.body,
      mutationId: input.mutationId,
    }),
  })
}

export async function completeDuringWorkflow(orderId: string,
  input: {
    objects: Array<{
      objectId: string
      front: { clientPhotoId: string | null; mediaId: string | null }
      left: { clientPhotoId: string | null; mediaId: string | null }
      right: { clientPhotoId: string | null; mediaId: string | null }
      back: { clientPhotoId: string | null; mediaId: string | null }
      extraPhotos: Array<{ clientPhotoId: string | null; mediaId: string | null }>
      isMissingOnStore?: boolean
      completionMode?: 'photos' | 'cancelled_with_reason'
      cancellationReason?: string | null
    }>
    croGas: {
      mode: 'measured' | 'deferred_to_coordinator'
      quantityKg: string | null
      nameplate: { clientPhotoId: string | null; mediaId: string | null } | null
      scaleWithCylinder: { clientPhotoId: string | null; mediaId: string | null } | null
    } | null
  },
  mutationId: string = `during-complete-${crypto.randomUUID()}`,
): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/complete`, {
    method: 'POST',
    body: JSON.stringify({
      objects: input.objects,
      croGas: input.croGas,
      mutationId,
    }),
  })
}

export async function downloadForemanMediaPreview(orderId: string,
  mediaId: string,
  fallbackContentType?: string | null,
): Promise<{ blob: Blob; contentType: string }> {
  const response = await apiFetch(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/preview`, {
    method: 'GET',
    headers: {
      Accept: 'image/*',
    },
  })

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `Failed to download preview: ${response.status}`)
  }

  const bytesBuffer = await response.arrayBuffer()
  const bytes = new Uint8Array(bytesBuffer)
  const contentType = normalizePreviewContentType(response.headers.get('content-type'), fallbackContentType, bytes)

  return {
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  }
}
