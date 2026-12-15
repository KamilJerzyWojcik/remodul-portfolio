import { apiRequest } from '../../shared/api/apiClient'

export type DashboardEvent = {
  eventId: string
  occurredAt: string
  eventType: string
  payloadJson: string
}

export async function listDashboardEvents(): Promise<DashboardEvent[]> {
  return apiRequest<DashboardEvent[]>('/api/dashboard/events', { method: 'GET' })
}

