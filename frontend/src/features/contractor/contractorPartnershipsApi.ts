import { apiRequest } from '../../shared/api/apiClient'
import type { ContractSummary, PartnershipBlockReason } from '../client/clientPartnershipsApi'

export type ContractorPartnershipListItem = {
  partnershipId: string
  clientAccountId: string
  clientCompanyName: string
  isArchived: boolean
  contract: ContractSummary | null
  orderCreationAllowed: boolean
  orderCreationBlockReasons: PartnershipBlockReason[]
}

export async function listPartnerships(): Promise<ContractorPartnershipListItem[]> {
  return apiRequest<ContractorPartnershipListItem[]>('/api/contractor/partnerships', { method: 'GET' })
}
