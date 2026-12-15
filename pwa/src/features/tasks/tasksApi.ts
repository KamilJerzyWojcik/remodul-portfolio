import { apiRequest } from '../../shared/api/apiClient'
import type { ForemanTaskDetail, ForemanTaskListItem } from './taskTypes'

export async function listForemanTasks(signal?: AbortSignal): Promise<ForemanTaskListItem[]> {
  return apiRequest<ForemanTaskListItem[]>('/api/pwa/foreman/tasks', {
    method: 'GET',
    signal,
  })
}

export async function getForemanTaskDetail(orderId: string,
  signal?: AbortSignal,
): Promise<ForemanTaskDetail> {
  return apiRequest<ForemanTaskDetail>(`/api/pwa/foreman/tasks/${orderId}`, {
    method: 'GET',
    signal,
  })
}
