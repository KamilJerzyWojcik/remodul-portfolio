import { apiRequest } from '../../shared/api/apiClient'

export type ForemanAvailabilityItem = {
  foremanId: string
  fullName: string
  selectable: boolean
}

export async function listForemanAvailability(date: string): Promise<ForemanAvailabilityItem[]> {
  return apiRequest<ForemanAvailabilityItem[]>(`/api/contractor/foremen/availability?date=${encodeURIComponent(date)}`, {
    method: 'GET',
  })
}
