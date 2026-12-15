import { Link } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import {
  nextStepKey,
  planningStatus,
  statusBadgeClass,
  statusCardClass,
  statusLabelKey,
  type OrdersV2PlanningOrdersRole,
} from './planningCalendarStatus'
import { formatLongDate } from './planningCalendarDate'

export function PlanningDayModal({
  openIso,
  entries,
  ordersRole,
  language,
  t,
  onClose,
}: {
  openIso: string | null
  entries: OrdersV2PlanningCalendarItem[]
  ordersRole: OrdersV2PlanningOrdersRole
  language: 'pl' | 'en'
  t: (key: string) => string
  onClose: () => void
}) {
  if (!openIso) return null

  return (
    <div data-testid="orders-v2-planning-day-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        data-testid="orders-v2-planning-day-modal"
        className="max-h-[88vh] w-full max-w-3xl overflow-auto rounded-surface border border-border bg-surface p-4 shadow-xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-base font-semibold text-ink">
            {t('ordersV2.planning.modal.dayTitle').replace('{date}', formatLongDate(openIso, language))}
          </div>
          <div className="rounded-control border border-border bg-surface2 px-2 py-1 text-xs font-medium text-ink/80">
            {t('ordersV2.planning.dayCount').replace('{count}', String(entries.length))}
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {entries.length === 0 ? (
            <div className="rounded-control border border-dashed border-border px-3 py-2 text-sm text-ink/70">
              {t('ordersV2.planning.emptyDay')}
            </div>
          ) : (
            entries.map((entry) => (
              <Link
                key={entry.orderId}
                to={`/orders-v2/orders/${entry.orderId}`}
                data-testid="orders-v2-planning-day-modal-entry"
                className={`block rounded-control border px-3 py-2 hover:bg-panel ${statusCardClass(planningStatus(entry))}`}
                onClick={onClose}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-ink">{entry.orderNumber}</div>
                  <span className={statusBadgeClass(planningStatus(entry))}>
                    {t(statusLabelKey(planningStatus(entry), ordersRole))}
                  </span>
                </div>
                <div className="mt-1 text-sm text-ink/85">
                  {entry.locationLabel} • {entry.specialistLabel} • {entry.partnerLabel}
                </div>
                {nextStepKey(planningStatus(entry), ordersRole) ? (
                  <div className="mt-1 inline-flex rounded-control border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {t(nextStepKey(planningStatus(entry), ordersRole) ?? 'ordersV2.planning.nextStep.fillDetails')}
                  </div>
                ) : null}
              </Link>
            ))
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            data-testid="orders-v2-planning-day-modal-close"
            className="rounded-control border border-border bg-surface px-3 py-1 text-sm font-semibold text-ink hover:bg-panel"
            onClick={onClose}
          >
            {t('ordersV2.planning.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
