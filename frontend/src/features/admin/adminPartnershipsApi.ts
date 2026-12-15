import { apiRequest } from '../../shared/api/apiClient'

export type PartnershipListItem = {
  partnershipId: string
  clientAccountId: string
  contractorAccountId: string
  isArchived: boolean
  clientCompanyName: string
  contractorCompanyName: string
}

export type CreatePartnershipResponse = {
  partnershipId: string
}

export async function listPartnerships(): Promise<PartnershipListItem[]> {
  return apiRequest<PartnershipListItem[]>('/api/admin/partnerships', { method: 'GET' })
}

export async function createPartnership(clientAccountId: string,
  contractorAccountId: string,
): Promise<CreatePartnershipResponse> {
  return apiRequest<CreatePartnershipResponse>('/api/admin/partnerships', {
    method: 'POST',
    body: JSON.stringify({ clientAccountId, contractorAccountId }),
  })
}

export async function archivePartnership(partnershipId: string): Promise<void> {
  await apiRequest(`/api/admin/partnerships/${partnershipId}/archive`, { method: 'POST' })
}

export async function restorePartnership(partnershipId: string): Promise<void> {
  await apiRequest(`/api/admin/partnerships/${partnershipId}/restore`, { method: 'POST' })
}

