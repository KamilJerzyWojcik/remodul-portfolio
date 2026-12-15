import { Link } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { formatLongDate, type PlanningCalendarLanguage } from './planningCalendarDate'
import {
  nextStepKey,
  planningStatus,
  statusBadgeClass,
  statusCardClass,
  statusLabelKey,
  type OrdersV2PlanningOrdersRole,
} from './planningCalendarStatus'

export function PlanningSelectedDayPanel({
  selectedDate,
  entries,
  criticalOnly,
  ordersRole,
  language,
  t,
  onToggleCritical,
}: {
  selectedDate: string
  entries: OrdersV2PlanningCalendarItem[]
  criticalOnly: boolean
  ordersRole: OrdersV2PlanningOrdersRole
  language: PlanningCalendarLanguage
  t: (key: string) => string
  onToggleCritical: () => void
}) {
  return (
    <section data-testid="orders-v2-planning-day-panel" className="rounded-surface border border-border bg-surface2 p-3">
      <div className="sticky top-2 z-10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface2/95 px-2 py-2 backdrop-blur">
        <div className="text-sm font-semibold text-ink">
          {t('ordersV2.planning.dayPanelTitle').replace('{date}', formatLongDate(selectedDate, language))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="orders-v2-planning-day-filter-critical"
            aria-pressed={criticalOnly}
            className={
              criticalOnly
                ? 'rounded-control border border-primary/50 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary'
                : 'rounded-control border border-border bg-surface px-2 py-1 text-xs font-semibold text-ink/80 hover:bg-panel'
            }
            onClick={onToggleCritical}
          >
            Critical
          </button>
          <div className="text-xs font-medium text-ink">
            {t('ordersV2.planning.dayCount').replace('{count}', String(entries.length))}
          </div>
        </div>
      </div>
      {entries.length === 0 ? (
        <div className="rounded-control border border-dashed border-border px-3 py-2 text-sm text-ink/70">
          {t('ordersV2.planning.emptyDay')}
        </div>
      ) : (
        <div className="max-h-[440px] space-y-2 overflow-auto pr-1">
          {entries.map((entry) => (
            <Link
              key={entry.orderId}
              to={`/orders-v2/orders/${entry.orderId}`}
              data-testid="orders-v2-planning-day-panel-entry"
              className={`block rounded-control border px-3 py-2 hover:bg-panel ${statusCardClass(planningStatus(entry))}`}
            >
              <div className="mt-0.5 text-sm font-semibold text-ink">{entry.orderNumber}</div>
              <span
                data-testid={`orders-v2-planning-entry-status-${entry.orderId}`}
                data-status={planningStatus(entry)}
                className={statusBadgeClass(planningStatus(entry))}
              >
                {t(statusLabelKey(planningStatus(entry), ordersRole))}
              </span>
              <div className="mt-1 text-sm text-ink/85">
                {entry.locationLabel} • {entry.specialistLabel} • {entry.partnerLabel}
              </div>
              {nextStepKey(planningStatus(entry), ordersRole) ? (
                <div data-testid={`orders-v2-planning-day-panel-next-step-${entry.orderId}`} className="mt-1 text-xs font-medium text-primary">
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
