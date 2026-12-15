import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import {
  listOrderV2PlanningCalendar,
  listOrderV2PlanningCalendarFuture,
} from './ordersV2Api'
import { buildCoordinatorTodayBoard } from './model/coordinatorTodayBoard'
import {
  formatLongDate,
} from './planning/planningCalendarDate'
import {
  planningStatus,
  resolveActionLabelKey,
  resolveStatusLabelKey,
  statusCardClass,
  type OrdersV2PlanningOrdersRole,
} from './planning/planningCalendarStatus'
import {
  buildFutureDayModels,
  buildFutureSummary,
  buildPriorityEntries,
  entriesForDate,
  filterCriticalEntries,
  groupByDate,
} from './planning/planningCalendarVm'
import { PlanningDayModal } from './planning/PlanningDayModal'
import { PlanningFuturePanel } from './planning/PlanningFuturePanel'
import { PlanningGrid } from './planning/PlanningGrid'
import { PlanningKpiStrip } from './planning/PlanningKpiStrip'
import { PlanningPriorityPanel } from './planning/PlanningPriorityPanel'
import { PlanningSelectedDayPanel } from './planning/PlanningSelectedDayPanel'
import { usePlanningCalendarPage } from './planning/usePlanningCalendarPage'

type OrdersRole = OrdersV2PlanningOrdersRole

export function OrdersV2PlanningCalendarPage({
  ordersRole,
  todayOverrideIso,
}: {
  ordersRole: OrdersRole
  todayOverrideIso?: string
}) {
  const { t, language } = useI18n()
  const [dayPanelCriticalOnly, setDayPanelCriticalOnly] = useState(false)
  const planningPage = usePlanningCalendarPage({    todayOverrideIso,
    listPlanningCalendar: listOrderV2PlanningCalendar,
    listPlanningCalendarFuture: listOrderV2PlanningCalendarFuture,
  })
  const {
    loading,
    error,
    entries,
    futureEntries,
    futureOpen,
    selectedDate,
    pendingTodayIso,
    dayModalIso,
    range,
    todayRefDate,
    goToToday,
    shiftWeek,
    applyNewDay,
    toggleFutureOpen,
    selectDate,
    openDayModal,
    closeDayModal,
  } = planningPage
  const entriesByDate = useMemo(() => groupByDate(entries), [entries])
  const futureByDate = useMemo(() => groupByDate(futureEntries), [futureEntries])
  const allEntriesByDate = useMemo(() => groupByDate([...entries, ...futureEntries]), [entries, futureEntries])
  const priorityEntries = useMemo(() => buildPriorityEntries(entries), [entries])
  const selectedEntries = useMemo(() => entriesForDate(allEntriesByDate, selectedDate), [allEntriesByDate, selectedDate])
  const visibleSelectedEntries = useMemo(
    () => (dayPanelCriticalOnly ? filterCriticalEntries(selectedEntries) : selectedEntries),
    [dayPanelCriticalOnly, selectedEntries],
  )
  const dayModalEntries = useMemo(() => entriesForDate(allEntriesByDate, dayModalIso), [allEntriesByDate, dayModalIso])
  const futureDays = useMemo(() => buildFutureDayModels(futureByDate), [futureByDate])
  const futureSummary = useMemo(() => buildFutureSummary(futureDays), [futureDays])
  const todayBoard = useMemo(
    () => (ordersRole === 'Koordynator' ? buildCoordinatorTodayBoard(entries) : null),
    [entries, ordersRole],
  )
  const todayCount = entriesByDate.get(range.from)?.length ?? 0
  const missingDetailsCount = entries.filter((entry) => planningStatus(entry) === 'MissingDetails').length
  const missingEstimateCount = entries.filter((entry) => planningStatus(entry) === 'MissingEstimate').length
  const readyToStartExecutionCount = entries.filter((entry) => planningStatus(entry) === 'ReadyToStartExecution').length
  const invoicedCount = entries.filter((entry) => planningStatus(entry) === 'Invoiced').length
  const titleKey = ordersRole === 'Koordynator' ? 'ordersV2.planning.titleCoordinator' : 'ordersV2.planning.title'
  const subtitleKey = ordersRole === 'Koordynator' ? 'ordersV2.planning.subtitleCoordinator' : 'ordersV2.planning.subtitle'

  return (
    <div data-testid="orders-v2-planning-landing" className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">{t(titleKey)}</h1>
          <p className="text-sm text-ink/75">{t(subtitleKey)}</p>
        </div>
        <div data-testid="orders-v2-planning-role" className="rounded-control border border-border bg-surface2 px-3 py-1 text-xs font-medium text-ink/80">
          {ordersRole}
        </div>
      </header>

      {pendingTodayIso ? (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/40 bg-primary/10 px-3 py-2">
          <div className="text-sm text-ink">
            {t('ordersV2.planning.midnightBanner').replace('{date}', formatLongDate(pendingTodayIso, language))}
          </div>
          <button type="button" className="text-sm font-medium text-primary" onClick={applyNewDay}>
            {t('ordersV2.planning.midnightRefresh')}
          </button>
        </section>
      ) : null}

      {loading ? <div data-testid="orders-v2-planning-loading" className="text-sm text-ink/70">{t('ordersV2.planning.loading')}</div> : null}
      {error ? (
        <div data-testid="orders-v2-planning-error" className="rounded-control border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-500">
          {t(error)}
        </div>
      ) : null}

      <PlanningKpiStrip
        counts={{
          today: todayCount,
          missingDetails: missingDetailsCount,
          missingEstimate: missingEstimateCount,
          readyToStartExecution: readyToStartExecutionCount,
          invoiced: invoicedCount,
        }}
        t={t}
      />

      {todayBoard ? (
        <section data-testid="orders-v2-planning-today-board" className="space-y-3 rounded-surface border border-border bg-surface2 p-3">
          <div>
            <div className="text-sm font-semibold text-ink">{t('ordersV2.planning.todayBoard.title')}</div>
            <div className="text-xs text-ink/75">{t('ordersV2.planning.todayBoard.subtitle')}</div>
          </div>

          <div className="grid gap-2 lg:grid-cols-2 xl:grid-cols-4">
            {todayBoard.summaryBuckets.map((bucket) => (
              <article
                key={bucket.id}
                data-testid={`orders-v2-planning-summary-${bucket.id}`}
                className="rounded-control border border-border bg-surface px-3 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-ink">{t(bucket.titleKey)}</div>
                    <div className="mt-1 text-xs text-ink/75">{t(bucket.hintKey)}</div>
                  </div>
                  <div
                    data-testid={`orders-v2-planning-summary-${bucket.id}-count`}
                    className="rounded-control border border-primary/40 bg-primary/10 px-2 py-1 text-sm font-semibold text-primary"
                  >
                    {bucket.count}
                  </div>
                </div>
                {bucket.firstEntry ? (
                  <div className="mt-3 space-y-2">
                    <div className="rounded-control border border-border bg-surface2 px-3 py-2">
                      <div className="text-sm font-semibold text-ink">{bucket.firstEntry.orderNumber}</div>
                      <div className="text-xs text-ink/75">{bucket.firstEntry.locationLabel}</div>
                    </div>
                    {bucket.actionLabelKey ? (
                      <Link
                        to={`/orders-v2/orders/${bucket.firstEntry.orderId}`}
                        data-testid={`orders-v2-planning-summary-action-${bucket.id}`}
                        className="inline-flex rounded-control border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/15"
                      >
                        {t(resolveActionLabelKey(bucket.actionLabelKey, bucket.firstEntry.planningStatus, ordersRole))}
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-3 rounded-control border border-dashed border-border px-3 py-2 text-xs text-ink/70">
                    {t('ordersV2.planning.todayBoard.empty')}
                  </div>
                )}
              </article>
            ))}
          </div>

          <div
            data-testid="orders-v2-planning-quick-paths"
            className="grid gap-2 md:grid-cols-2 xl:grid-cols-4"
          >
            {todayBoard.quickPaths.map((quickPath) => (
              <article
                key={quickPath.id}
                data-testid={`orders-v2-planning-quick-path-${quickPath.id}`}
                className="rounded-control border border-border bg-surface px-3 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold text-ink">{t(quickPath.titleKey)}</div>
                  <div
                    data-testid={`orders-v2-planning-quick-path-${quickPath.id}-count`}
                    className="rounded-control border border-primary/40 bg-primary/10 px-2 py-1 text-sm font-semibold text-primary"
                  >
                    {quickPath.count}
                  </div>
                </div>
                {quickPath.firstEntry ? (
                  <div className="mt-3 space-y-2">
                    <div className="rounded-control border border-border bg-surface2 px-3 py-2">
                      <div className="text-sm font-semibold text-ink">{quickPath.firstEntry.orderNumber}</div>
                      <div className="text-xs text-ink/75">{quickPath.firstEntry.locationLabel}</div>
                    </div>
                    <Link
                      to={`/orders-v2/orders/${quickPath.firstEntry.orderId}`}
                      data-testid={`orders-v2-planning-quick-path-action-${quickPath.id}`}
                      className="inline-flex rounded-control border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/15"
                    >
                      {t(quickPath.actionLabelKey)}
                    </Link>
                  </div>
                ) : (
                  <div className="mt-3 rounded-control border border-dashed border-border px-3 py-2 text-xs text-ink/70">
                    {t('ordersV2.planning.todayBoard.empty')}
                  </div>
                )}
              </article>
            ))}
          </div>

          <div className="grid gap-3 xl:grid-cols-3">
            {todayBoard.focusSections.map((section) => (
              <article
                key={section.id}
                data-testid={`orders-v2-planning-focus-${section.id}`}
                className="rounded-control border border-border bg-surface px-3 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-ink">{t(section.titleKey)}</div>
                  <div className="rounded-control border border-border bg-surface2 px-2 py-0.5 text-xs font-medium text-ink/80">
                    {section.count}
                  </div>
                </div>
                {section.entries.length === 0 ? (
                  <div className="mt-3 rounded-control border border-dashed border-border px-3 py-2 text-xs text-ink/70">
                    {t(section.emptyKey)}
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {section.entries.slice(0, 3).map((entry) => (
                      <Link
                        key={entry.orderId}
                        to={`/orders-v2/orders/${entry.orderId}`}
                        data-testid={`orders-v2-planning-focus-entry-${section.id}-${entry.orderId}`}
                        className={`block rounded-control border px-3 py-2 hover:bg-panel ${statusCardClass(entry.planningStatus)}`}
                      >
                        <span className="rounded-control border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-ink/80">
                          {t(resolveStatusLabelKey(entry.statusLabelKey, entry.planningStatus, ordersRole))}
                        </span>
                        <div className="mt-1 text-sm font-semibold text-ink">{entry.orderNumber}</div>
                        <div className="mt-1 text-xs text-ink/75">{entry.locationLabel}</div>
                        {entry.actionLabelKey ? (
                          <div className="mt-1 text-xs font-semibold text-primary">
                            {t(resolveActionLabelKey(entry.actionLabelKey, entry.planningStatus, ordersRole))}
                          </div>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {ordersRole === 'Koordynator' ? (
        <PlanningPriorityPanel
          entries={priorityEntries}
          ordersRole={ordersRole}
          language={language}
          t={t}
        />
      ) : null}

      <PlanningGrid
        range={range}
        selectedDate={selectedDate}
        entriesByDate={entriesByDate}
        todayRefDate={todayRefDate}
        language={language}
        t={t}
        onGoToToday={goToToday}
        onShiftWeek={shiftWeek}
        onSelectDate={selectDate}
      />

      <PlanningSelectedDayPanel
        selectedDate={selectedDate}
        entries={visibleSelectedEntries}
        criticalOnly={dayPanelCriticalOnly}
        ordersRole={ordersRole}
        language={language}
        t={t}
        onToggleCritical={() => setDayPanelCriticalOnly((value) => !value)}
      />

      {ordersRole === 'Koordynator' ? (
        <PlanningFuturePanel
          open={futureOpen}
          days={futureDays}
          summary={futureSummary}
          selectedDate={selectedDate}
          todayRefDate={todayRefDate}
          ordersRole={ordersRole}
          language={language}
          t={t}
          onToggle={toggleFutureOpen}
          onOpenDay={openDayModal}
        />
      ) : null}

      <PlanningDayModal
        openIso={dayModalIso}
        entries={dayModalEntries}
        ordersRole={ordersRole}
        language={language}
        t={t}
        onClose={closeDayModal}
      />
    </div>
  )
}
