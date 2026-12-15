import { describe, expect, test } from 'vitest'
import { createPwaTasksRuntimeScopeKey } from './tasksRuntimeScope'

describe('createPwaTasksRuntimeScopeKey', () => {
  test('keeps snapshots separated per orders role for the same account and tenant', () => {
    const workerScope = createPwaTasksRuntimeScopeKey({      accountId: 'account-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    })

    const partnerScope = createPwaTasksRuntimeScopeKey({      accountId: 'account-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Partner',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    })

    expect(workerScope).toBe('Pracownik::account-1::tenant-1')
    expect(partnerScope).toBe('Partner::account-1::tenant-1')
    expect(workerScope).not.toBe(partnerScope)
  })
})
