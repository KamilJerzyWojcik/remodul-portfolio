import type { PwaAuthSession } from '../auth/authTypes'

export function createPwaTasksRuntimeScopeKey(session: PwaAuthSession | null): string | null {
  const accountId = session?.accountId?.trim()
  if (!accountId) {
    return null
  }

  const ordersRole = session?.ordersRole?.trim()
  const tenantAccountId = session?.tenantAccountId?.trim() || accountId
  return `${encodeURIComponent(ordersRole ?? 'unknown')}::${encodeURIComponent(accountId)}::${encodeURIComponent(tenantAccountId)}`
}
