import { Link } from 'react-router-dom'
import {
  formatLongDate,
  getRelativeDayLabel,
  parseIsoDate,
  type PlanningCalendarLanguage,
} from './planningCalendarDate'
import {
  planningStatus,
  statusBadgeClass,
  statusLabelKey,
  type OrdersV2PlanningOrdersRole,
} from './planningCalendarStatus'
import type { FutureDayModel, FutureSummary } from './planningCalendarVm'

export function PlanningFuturePanel({
  open,
  days,
  summary,
  selectedDate,
  todayRefDate,
  ordersRole,
  language,
  t,
  onToggle,
  onOpenDay,
}: {
  open: boolean
  days: FutureDayModel[]
  summary: FutureSummary
  selectedDate: string
  todayRefDate: Date
  ordersRole: OrdersV2PlanningOrdersRole
  language: PlanningCalendarLanguage
  t: (key: string) => string
  onToggle: () => void
  onOpenDay: (isoDate: string) => void
}) {
  return (
    <section className="rounded-surface border border-border bg-surface2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="orders-v2-planning-future-toggle"
          className="rounded-control border border-border bg-surface px-3 py-1 text-sm font-semibold text-ink hover:bg-panel"
          onClick={onToggle}
        >
          {open ? t('ordersV2.planning.hideFuture') : t('ordersV2.planning.showFuture')}
        </button>
        <div className="text-xs text-ink/70">
          {t('ordersV2.planning.future.summaryDates').replace('{count}', String(summary.dates))} •{' '}
          {t('ordersV2.planning.future.summaryOrders').replace('{count}', String(summary.orders))}
        </div>
      </div>
      {open ? (
        <div data-testid="orders-v2-planning-future-list" className="mt-3 space-y-3">
          {days.length === 0 ? (
            <div className="rounded-control border border-dashed border-border px-3 py-2 text-sm text-ink/70">
              {t('ordersV2.planning.future.empty')}
            </div>
          ) : (
            <>
              <div data-testid="orders-v2-planning-future-summary" className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-control border border-border bg-surface px-2 py-1 text-ink/85">
                  {t('ordersV2.planning.future.summaryDates').replace('{count}', String(summary.dates))}
                </span>
                <span className="rounded-control border border-border bg-surface px-2 py-1 text-ink/85">
                  {t('ordersV2.planning.future.summaryOrders').replace('{count}', String(summary.orders))}
                </span>
                <span className="rounded-control border border-orange-400/50 bg-orange-500/15 px-2 py-1 font-semibold text-orange-700 dark:border-orange-600/40 dark:bg-orange-900/30 dark:text-orange-300">
                  {t('ordersV2.planning.future.needsAction').replace('{count}', String(summary.needsAction))}
                </span>
              </div>
              {days.map((day) => {
                const dayActive = day.iso === selectedDate

                return (
                  <article
                    key={day.iso}
                    data-testid={`orders-v2-planning-future-day-card-${day.iso}`}
                    className={dayActive ? 'rounded-control border border-primary/60 bg-primary/10 p-3' : 'rounded-control border border-border bg-surface p-3'}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-ink">{formatLongDate(day.iso, language)}</div>
                        <div className="mt-1 text-xs text-ink/70">{getRelativeDayLabel(parseIsoDate(day.iso), todayRefDate, t)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-control border border-border bg-surface2 px-2 py-0.5 text-xs text-ink/80">
                          {t('ordersV2.planning.dayCount').replace('{count}', String(day.entries.length))}
                        </span>
                        {day.criticalCount > 0 ? (
                          <span className="rounded-control border border-orange-400/50 bg-orange-500/15 px-2 py-0.5 text-xs font-semibold text-orange-700 dark:border-orange-600/40 dark:bg-orange-900/30 dark:text-orange-300">
                            {t('ordersV2.planning.future.needsAction').replace('{count}', String(day.criticalCount))}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 space-y-2">
                      {day.preview.map((entry) => (
                        <Link
                          key={entry.orderId}
                          to={`/orders-v2/orders/${entry.orderId}`}
                          data-testid={`orders-v2-planning-future-preview-${day.iso}-${entry.orderId}`}
                          className="block rounded-control border border-border bg-surface2 px-3 py-2 hover:bg-panel"
                        >
                          <span className={statusBadgeClass(planningStatus(entry))}>
                            {t(statusLabelKey(planningStatus(entry), ordersRole))}
                          </span>
                          <div className="mt-1 text-xs text-ink/80">
                            {entry.locationLabel} • {entry.specialistLabel} • {entry.partnerLabel}
                          </div>
                        </Link>
                      ))}
                      {day.hiddenCount > 0 ? <div className="text-xs font-medium text-primary">+{day.hiddenCount}</div> : null}
                    </div>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        data-testid={`orders-v2-planning-future-show-day-${day.iso}`}
                        className="inline-flex items-center gap-1 rounded-control border border-primary/50 bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(31,103,214,0.25)] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        onClick={() => onOpenDay(day.iso)}
                      >
                        <span aria-hidden>↗</span>
                        {t('ordersV2.planning.future.showAll').replace('{count}', String(day.entries.length))}
                      </button>
                    </div>
                  </article>
                )
              })}
            </>
          )}
        </div>
      ) : null}
    </section>
  )
}
