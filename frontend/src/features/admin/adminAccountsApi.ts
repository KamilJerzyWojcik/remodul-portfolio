import { apiRequest } from '../../shared/api/apiClient'

export type AdminAccountRole = 'Client' | 'Contractor'
export type AccountStatus = 'Active' | 'Deactivated'

export type AccountListItem = {
  accountId: string
  companyName: string
  login: string
  role: AdminAccountRole
  status: AccountStatus
}

export type CreateAccountResponse = {
  accountId: string
  generatedPassword: string
}

export type ResetPasswordResponse = {
  generatedPassword: string
}

export async function listAccounts(): Promise<AccountListItem[]> {
  return apiRequest<AccountListItem[]>('/api/admin/accounts', { method: 'GET' })
}

export async function createAccount(role: AdminAccountRole,
  companyName: string,
  login: string,
): Promise<CreateAccountResponse> {
  return apiRequest<CreateAccountResponse>('/api/admin/accounts', {
    method: 'POST',
    body: JSON.stringify({ role, companyName, login }),
  })
}

export async function resetPassword(accountId: string): Promise<ResetPasswordResponse> {
  return apiRequest<ResetPasswordResponse>(`/api/admin/accounts/${accountId}/reset-password`, {
    method: 'POST',
  })
}

export async function deactivateAccount(accountId: string): Promise<void> {
  await apiRequest(`/api/admin/accounts/${accountId}/deactivate`, { method: 'POST' })
}

