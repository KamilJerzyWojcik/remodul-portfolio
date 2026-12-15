import { dashboardPathForRole, resolveSessionLanding } from './authRouting'

describe('resolveSessionLanding', () => {
  test('routes tenant owner to tenant dashboard', () => {
    expect(
      resolveSessionLanding({
        accountKind: 'TenantOwner',
        role: 'Contractor',
        ordersRole: 'Wykonawca',
      }),
    ).toEqual({
      kind: 'route',
      path: '/contractor',
    })
  })

  test('routes coordinator to planning calendar', () => {
    expect(
      resolveSessionLanding({
        accountKind: 'OrdersActor',
        role: 'Contractor',
        ordersRole: 'Koordynator',
      }),
    ).toEqual({
      kind: 'route',
      path: '/orders-v2/coordinator/calendar',
    })
  })

  test('routes warehouseman to predictable no-access state', () => {
    expect(
      resolveSessionLanding({
        accountKind: 'OrdersActor',
        role: 'Client',
        ordersRole: 'Magazynier',
      }),
    ).toEqual({
      kind: 'route',
      path: '/orders-v2/no-access',
    })
  })

  test('treats unsupported or missing orders actor landing as invalid session', () => {
    expect(
      resolveSessionLanding({
        accountKind: 'OrdersActor',
        role: 'Contractor',
        ordersRole: 'Partner',
      }),
    ).toEqual({ kind: 'login' })

    expect(
      resolveSessionLanding({
        accountKind: 'OrdersActor',
        role: 'Client',
        ordersRole: null,
      }),
    ).toEqual({ kind: 'login' })
  })
})

describe('dashboardPathForRole', () => {
  test('keeps tenant dashboards for top-level roles', () => {
    expect(dashboardPathForRole('Admin')).toBe('/admin')
    expect(dashboardPathForRole('Client')).toBe('/client')
    expect(dashboardPathForRole('Contractor')).toBe('/contractor')
  })
})
