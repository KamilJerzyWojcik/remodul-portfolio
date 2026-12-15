import { apiRequest } from '../../shared/api/apiClient'
import { listForemanAvailability, type ForemanAvailabilityItem } from '../foremen/foremanAvailabilityApi'
export type { ForemanAvailabilityItem } from '../foremen/foremanAvailabilityApi'

export type ForemanListItem = {
  foremanId: string
  firstName: string
  lastName: string
  phone: string
  fullName: string
}

export async function listForemen(): Promise<ForemanListItem[]> {
  return apiRequest<ForemanListItem[]>('/api/contractor/foremen', { method: 'GET' })
}

export async function createForeman(input: { firstName: string; lastName: string; phone: string },
): Promise<{ foremanId: string }> {
  return apiRequest<{ foremanId: string }>('/api/contractor/foremen', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function listAvailability(date: string): Promise<ForemanAvailabilityItem[]> {
  return listForemanAvailability(date)
}
