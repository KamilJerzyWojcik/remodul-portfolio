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
  displayName?: string | null
}

export type MeResponse = {
  accountId: string
  role: Role
  accountKind: AccountKind
  tenantRole?: Role
  ordersRole?: OrdersRole | null
  tenantAccountId?: string | null
  companyName: string
  displayName?: string | null
}

export type PwaAuthSession = {
  accountId: string
  accountKind: AccountKind
  role: Role
  tenantRole?: Role
  ordersRole?: OrdersRole | null
  tenantAccountId?: string | null
  companyName: string
  displayName?: string | null
}
