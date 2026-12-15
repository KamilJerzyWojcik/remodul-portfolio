import { apiRequest } from '../../shared/api/apiClient'

export type Role = 'Admin' | 'Client' | 'Contractor'
export type AccountKind = 'Admin' | 'TenantOwner' | 'OrdersActor'
export type OrdersRole =
  | 'Klient'
  | 'Specjalista'
  | 'Partner'
  | 'Magazynier'
  | 'Wykonawca'
  | 'Koordynator'
  | 'Podwykonawca'
  | 'Pracownik'

export type LoginResponse = {
  role: Role
  accountKind: AccountKind
  tenantRole?: Role
  ordersRole?: OrdersRole | null
  tenantAccountId?: string | null
  accountId: string
  companyName: string
}

export type MeResponse = {
  accountId: string
  role: Role
  accountKind: AccountKind
  tenantRole?: Role
  ordersRole?: OrdersRole | null
  tenantAccountId?: string | null
  companyName: string
}

export async function login(login: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ login, password }),
  })
}

export async function me(): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/auth/me', { method: 'GET' })
}

export async function logout(): Promise<void> {
  await apiRequest<void>('/api/auth/logout', { method: 'POST' })
}
