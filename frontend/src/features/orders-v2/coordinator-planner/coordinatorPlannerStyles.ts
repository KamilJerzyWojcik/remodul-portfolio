import type { OrdersV2CoordinatorPlannerBadge } from '../ordersV2Api'

export function badgeClass(badge: OrdersV2CoordinatorPlannerBadge): string {
  switch (badge) {
    case 'MissingDetails':
      return 'status-badge status-badge--missing-details'
    case 'MissingEstimate':
      return 'status-badge status-badge--missing-estimate'
    case 'ReadyToStartExecution':
      return 'status-badge status-badge--ready'
    case 'WorkDocumentations':
      return 'status-badge status-badge--awaiting-work-documentation-seal'
    case 'Invoices':
      return 'status-badge status-badge--invoices'
    case 'Completed':
      return 'status-badge status-badge--default'
    default:
      return 'status-badge status-badge--default'
  }
}

export function plannerCardClass(badge: OrdersV2CoordinatorPlannerBadge): string {
  switch (badge) {
    case 'MissingDetails':
      return 'status-card status-card--missing-details'
    case 'MissingEstimate':
      return 'status-card status-card--missing-estimate'
    case 'ReadyToStartExecution':
      return 'status-card status-card--ready'
    case 'WorkDocumentations':
      return 'status-card status-card--awaiting-work-documentation-seal'
    case 'Invoices':
      return 'status-card status-card--invoices'
    case 'Completed':
      return 'status-card status-card--default'
    default:
      return 'status-card status-card--default'
  }
}
