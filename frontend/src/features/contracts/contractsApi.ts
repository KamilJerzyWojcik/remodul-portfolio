import { apiRequest } from '../../shared/api/apiClient'

export type ContractStatus = 'Draft' | 'Waiting' | 'Negotiation' | 'Active' | 'Closed'
export type PartyRole = 'None' | 'Client' | 'Contractor'

export type ContractDetails = {
  contractId: string
  partnershipId: string
  status: ContractStatus
  templateDayOfWeek: number
  arrivalFrom: string
  arrivalTo: string
  leadTimeDays: number
  cancellationFreeDays: number
  deviationsRequireJustification: boolean
  pendingAcceptanceByRole: PartyRole
  draftOwnerRole?: PartyRole | null
  hasDraft: boolean
  draftTemplateDayOfWeek?: number | null
  draftArrivalFrom?: string | null
  draftArrivalTo?: string | null
  draftLeadTimeDays?: number | null
}

export type ContractHistoryEntry = {
  entryId: string
  occurredAt: string
  entryType: string
  actorRole: PartyRole
  field?: string | null
  oldValue?: string | null
  newValue?: string | null
}

export async function getContract(contractId: string): Promise<ContractDetails> {
  return apiRequest<ContractDetails>(`/api/contracts/${contractId}`, { method: 'GET' })
}

export async function getContractHistory(contractId: string): Promise<ContractHistoryEntry[]> {
  return apiRequest<ContractHistoryEntry[]>(`/api/contracts/${contractId}/history`, { method: 'GET' })
}

export async function acceptContract(contractId: string): Promise<void> {
  await apiRequest(`/api/contracts/${contractId}/accept`, { method: 'POST' })
}

export async function sendContract(contractId: string): Promise<void> {
  await apiRequest(`/api/contracts/${contractId}/send`, { method: 'POST' })
}

export async function requestRenegotiation(contractId: string,
  input: { templateDayOfWeek?: number; arrivalFrom?: string; arrivalTo?: string; leadTimeDays?: number },
): Promise<void> {
  await apiRequest(`/api/contracts/${contractId}/request-renegotiation`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function closeContract(contractId: string): Promise<void> {
  await apiRequest(`/api/contracts/${contractId}/close`, { method: 'POST' })
}

export async function rejectContractRenegotiation(contractId: string): Promise<void> {
  await apiRequest(`/api/contracts/${contractId}/reject-renegotiation`, { method: 'POST' })
}
