export type CompanyRole = 'Client' | 'Contractor'

export function isCompanyRole(value: string | undefined | null): value is CompanyRole {
  return value === 'Client' || value === 'Contractor'
}

export function dashboardPath(role: CompanyRole): string {
  if (role === 'Client') return '/client'
  return '/contractor'
}

export function contractListPath(role: CompanyRole): string {
  if (role === 'Client') return '/client/partnerships'
  return '/contractor/partnerships'
}

export function contractDetailsPath(role: CompanyRole, contractId: string): string {
  if (role === 'Client') return `/client/contracts/${contractId}`
  return `/contractor/contracts/${contractId}`
}
