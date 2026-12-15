import { Link } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { formatDayHeading, type PlanningCalendarLanguage } from './planningCalendarDate'
import {
  nextStepKey,
  planningStatus,
  statusBadgeClass,
  statusCardClass,
  statusLabelKey,
  type OrdersV2PlanningOrdersRole,
} from './planningCalendarStatus'

export function PlanningPriorityPanel({
  entries,
  ordersRole,
  language,
  t,
}: {
  entries: OrdersV2PlanningCalendarItem[]
  ordersRole: OrdersV2PlanningOrdersRole
  language: PlanningCalendarLanguage
  t: (key: string) => string
}) {
  return (
    <section className="rounded-surface border border-border bg-surface2 p-3">
      <div className="mb-2 text-sm font-semibold text-ink">{t('ordersV2.planning.priority.title')}</div>
      {entries.length === 0 ? (
        <div className="rounded-control border border-dashed border-border px-3 py-2 text-sm text-muted">
          {t('ordersV2.planning.priority.empty')}
        </div>
      ) : (
        <div data-testid="orders-v2-planning-priority-list" className="space-y-2">
          {entries.map((entry) => (
            <Link
              key={entry.orderId}
              to={`/orders-v2/orders/${entry.orderId}`}
              data-testid="orders-v2-planning-priority-item"
              className={`block rounded-control border px-3 py-2 hover:bg-panel ${statusCardClass(planningStatus(entry))}`}
            >
              <span className={statusBadgeClass(planningStatus(entry))}>
                {t(statusLabelKey(planningStatus(entry), ordersRole))}
              </span>
              <div className="mt-1 text-xs text-ink/75">
                {formatDayHeading(entry.executionDate, language)} • {entry.locationLabel}
              </div>
              {nextStepKey(planningStatus(entry), ordersRole) ? (
                <div
                  data-testid={`orders-v2-planning-priority-next-step-${entry.orderId}`}
                  className="mt-1 inline-flex rounded-control border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
                >
                  {t(nextStepKey(planningStatus(entry), ordersRole) ?? 'ordersV2.planning.nextStep.fillDetails')}
                </div>
              ) : null}
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
