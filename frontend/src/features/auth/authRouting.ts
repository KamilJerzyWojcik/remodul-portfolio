import type { AccountKind, OrdersRole, Role } from './authApi'

type DashboardSession = {
  accountKind: AccountKind
  role: Role
  ordersRole?: OrdersRole | null
}

export type SessionLanding =
  | { kind: 'route'; path: string }
  | { kind: 'login' }

export function dashboardPathForRole(role: Role): string {
  switch (role) {
    case 'Admin':
      return '/admin'
    case 'Client':
      return '/client'
    case 'Contractor':
      return '/contractor'
    default:
      return '/login'
  }
}

export function resolveSessionLanding(session: DashboardSession): SessionLanding {
  switch (session.accountKind) {
    case 'Admin':
      return { kind: 'route', path: '/admin' }
    case 'TenantOwner':
      return { kind: 'route', path: dashboardPathForRole(session.role) }
    case 'OrdersActor':
      switch (session.ordersRole) {
        case 'Specjalista':
          return { kind: 'route', path: '/orders-v2/specialist' }
        case 'Magazynier':
          return { kind: 'route', path: '/orders-v2/no-access' }
        case 'Koordynator':
          return { kind: 'route', path: '/orders-v2/coordinator/calendar' }
        case 'Podwykonawca':
          return { kind: 'route', path: '/orders-v2/subcontractor' }
        default:
          return { kind: 'login' }
      }
    default:
      return { kind: 'login' }
  }
}
