import { apiFetch, apiRequest, buildApiErrorFromResponse } from '../../shared/api/apiClient'
import type { PartnerReviewDecision, PartnerTaskBuckets, PartnerTaskDetails } from './partnerTaskTypes'

export async function listPartnerTasks(signal?: AbortSignal): Promise<PartnerTaskBuckets> {
  return apiRequest<PartnerTaskBuckets>('/api/pwa/partner/tasks', {
    method: 'GET',
    signal,
  })
}

export async function getPartnerTaskDetails(orderId: string,
  signal?: AbortSignal,
): Promise<PartnerTaskDetails> {
  return apiRequest<PartnerTaskDetails>(`/api/orders-v2/orders/${orderId}/partner-view`, {
    method: 'GET',
    signal,
  })
}

export async function decidePartnerBeforeReview(orderId: string,
  payload: PartnerReviewDecision,
): Promise<void> {
  await apiRequest(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function decidePartnerAfterReview(orderId: string,
  payload: PartnerReviewDecision,
): Promise<void> {
  await apiRequest(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/decision`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Uploads the partner-signed modernization protocol. Backend accepts exactly
// one PDF or a photo package, appended under the canonical "files" field.
export async function uploadPartnerSignedModernizationProtocol(orderId: string, files: File | File[]): Promise<void> {
  const formData = new FormData()
  const packageFiles = Array.isArray(files) ? files : [files]
  for (const file of packageFiles) {
    formData.append('files', file)
  }

  await apiRequest(`/api/orders-v2/orders/${orderId}/modernization-protocol/upload-signed`, {
    method: 'POST',
    body: formData,
  })
}

// Slice 3b — partner pulls the original generated PDF to sign.
export function buildPartnerModernizationProtocolPdfUrl(orderId: string): string {
  return `/api/orders-v2/orders/${orderId}/modernization-protocol/pdf`
}

function normalizePreviewApiPath(previewUrl: string): string {
  if (previewUrl.startsWith('/api/')) {
    return previewUrl
  }

  const url = new URL(previewUrl, window.location.origin)
  if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
    return `${url.pathname}${url.search}`
  }

  throw new Error('Unsupported partner photo preview URL.')
}

export async function fetchPartnerTaskPhotoPreview(previewUrl: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await apiFetch(normalizePreviewApiPath(previewUrl), {
    method: 'GET',
    signal,
    headers: {
      Accept: 'image/*',
    },
  })

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `Partner photo preview failed: ${response.status}`)
  }

  return await response.blob()
}
