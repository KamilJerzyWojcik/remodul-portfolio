import type { OrdersV2PlanningCompletenessStatus } from '../../ordersV2Api'
import { calendarStatusBadgeClass } from '../model/detailsSelectors'

export function DetailsHeaderStatus({
  status,
  statusLabel,
  nextActionLabel,
}: {
  status: OrdersV2PlanningCompletenessStatus
  statusLabel: string
  nextActionLabel: string
}) {
  return (
    <div
      data-testid="orders-v2-details-header-status"
      className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface2 px-3 py-2 text-sm text-ink"
    >
      <span className="font-medium">Status:</span>
      <span
        data-testid="orders-v2-details-header-business-status"
        className={calendarStatusBadgeClass(status)}
      >
        {statusLabel}
      </span>
      <span className="ml-2 font-medium">Do zrobienia:</span>
      <span
        data-testid="orders-v2-details-header-next-action"
        className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold text-ink"
      >
        {nextActionLabel}
      </span>
    </div>
  )
}
