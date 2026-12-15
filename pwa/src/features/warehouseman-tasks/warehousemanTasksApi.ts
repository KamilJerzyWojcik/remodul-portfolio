import { apiFetch, apiRequest, buildApiErrorFromResponse } from '../../shared/api/apiClient'
import type { WarehousemanObjectDetail, WarehousemanTaskDetails, WarehousemanTaskListItem } from './warehousemanTaskTypes'

export type UploadedWarehousemanReceiptSlot = {
  mediaId: string
  slotKey: string
  storedPath: string
}

export async function listWarehousemanTasks(signal?: AbortSignal,
): Promise<WarehousemanTaskListItem[]> {
  return apiRequest<WarehousemanTaskListItem[]>('/api/pwa/warehouseman/tasks', {
    method: 'GET',
    signal,
  })
}

export async function getWarehousemanTaskDetails(orderId: string,
  signal?: AbortSignal,
): Promise<WarehousemanTaskDetails> {
  return apiRequest<WarehousemanTaskDetails>(`/api/pwa/warehouseman/tasks/${orderId}`, {
    method: 'GET',
    signal,
  })
}

export async function getWarehousemanObjectDetail(orderId: string,
  objectId: string,
  signal?: AbortSignal,
): Promise<WarehousemanObjectDetail> {
  return apiRequest<WarehousemanObjectDetail>(`/api/orders-v2/orders/${orderId}/warehouseman-objects/${objectId}`, {
    method: 'GET',
    signal,
  })
}

export async function uploadWarehousemanReceiptSlot(orderId: string,
  objectId: string,
  slotKey: string,
  blob: Blob,
): Promise<UploadedWarehousemanReceiptSlot> {
  const response = await apiFetch(
    `/api/orders-v2/orders/${orderId}/warehouseman-objects/${objectId}/receipt-slots/${slotKey}/content`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': blob.type || 'application/octet-stream',
      },
      body: blob,
    },
  )

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `Failed to upload warehouseman receipt slot: ${response.status}`)
  }

  return (await response.json()) as UploadedWarehousemanReceiptSlot
}

export async function completeWarehousemanTask(orderId: string): Promise<void> {
  const response = await apiFetch(`/api/orders-v2/orders/${orderId}/warehouseman-task/complete`, {
    method: 'POST',
  })

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `Failed to complete warehouseman task: ${response.status}`)
  }

  await response.text()
}
