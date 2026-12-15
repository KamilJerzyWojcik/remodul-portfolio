import { apiRequest } from '../../shared/api/apiClient'
import type { CoordinatorTaskDetails, CoordinatorTasksResponse } from './coordinatorTaskTypes'

export async function listCoordinatorTasks(signal?: AbortSignal): Promise<CoordinatorTasksResponse> {
  return apiRequest<CoordinatorTasksResponse>('/api/pwa/coordinator/tasks', {
    method: 'GET',
    signal,
  })
}

export async function getCoordinatorTaskDetails(
  orderId: string,
  signal?: AbortSignal,
): Promise<CoordinatorTaskDetails> {
  return apiRequest<CoordinatorTaskDetails>(`/api/pwa/coordinator/tasks/${orderId}`, {
    method: 'GET',
    signal,
  })
}
