import { apiRequest } from '../../shared/api/apiClient'

export type PartnershipContractStatus = 'Draft' | 'Waiting' | 'Active' | 'Closed'
export type PartnershipPendingAcceptanceRole = 'None' | 'Client' | 'Contractor'
export type PartnershipBlockReason = 'partnerArchived' | 'contractMissing' | 'contractNegotiation' | 'contractClosed'

export type ContractSummary = {
  contractId: string
  status: PartnershipContractStatus
  pendingAcceptanceByRole: PartnershipPendingAcceptanceRole
}

export type ClientPartnershipListItem = {
  partnershipId: string
  contractorAccountId: string
  contractorCompanyName: string
  isArchived: boolean
  contract: ContractSummary | null
  orderCreationAllowed: boolean
  orderCreationBlockReasons: PartnershipBlockReason[]
}

export type CreateContractResponse = {
  contractId: string
  status: 'Draft'
  pendingAcceptanceByRole: 'None'
}

export async function listPartnerships(): Promise<ClientPartnershipListItem[]> {
  return apiRequest<ClientPartnershipListItem[]>('/api/client/partnerships', { method: 'GET' })
}

export async function createDemolitionContract(partnershipId: string,
  input: { templateDayOfWeek: number; arrivalFrom: string; arrivalTo: string; leadTimeDays: number },
): Promise<CreateContractResponse> {
  return apiRequest<CreateContractResponse>(`/api/client/partnerships/${partnershipId}/contracts/demolition`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
