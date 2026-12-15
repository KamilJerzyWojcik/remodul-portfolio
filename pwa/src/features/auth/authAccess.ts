import type { AccountKind, OrdersRole } from './authTypes'

const ALLOWED_ORDERS_ROLES = new Set<OrdersRole>(['Pracownik', 'Partner', 'Magazynier', 'Koordynator'])

export function isAllowedPwaOrdersRole(ordersRole: OrdersRole | null | undefined): boolean {
  return !!ordersRole && ALLOWED_ORDERS_ROLES.has(ordersRole)
}

export function isAllowedPwaAccount(accountKind: AccountKind, ordersRole: OrdersRole | null | undefined): boolean {
  return accountKind === 'OrdersActor' && isAllowedPwaOrdersRole(ordersRole)
}
