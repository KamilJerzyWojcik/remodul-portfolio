import type { PwaAuthSession } from '../../auth/authTypes'

export function buildStartWorkOwnerKey(session: PwaAuthSession | null): string | null {
  const accountId = session?.accountId?.trim()
  if (!accountId) {
    return null
  }

  const tenantAccountId = session?.tenantAccountId?.trim() || accountId
  return `${encodeURIComponent(accountId)}::${encodeURIComponent(tenantAccountId)}`
}

export function buildStartWorkSessionScope(ownerKey: string, orderId: string): string {
  return `${ownerKey}::${encodeURIComponent(orderId)}`
}

export function buildAfterWorkSessionScope(ownerKey: string, orderId: string): string {
  return `${ownerKey}::${encodeURIComponent(orderId)}::after`
}
