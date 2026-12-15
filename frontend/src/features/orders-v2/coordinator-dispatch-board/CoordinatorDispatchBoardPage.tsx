import { CalendarDays, ChevronLeft, ChevronRight, Clock, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { cn } from '../../../lib/utils'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { Button } from '../../../shared/ui/Button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../../shared/ui/Sheet'
import type { OrdersV2CoordinatorPlannerBadge, OrdersV2CoordinatorPlannerItem } from '../ordersV2Api'
import { formatDispatchDay, formatDispatchRange } from './dispatchBoardDate'
import {
  dispatchCellKey,
  type CoordinatorDispatchOrderActionVm,
  type CoordinatorDispatchBoardVm,
  type DispatchReactionId,
} from './dispatchBoardVm'
import { type CoordinatorDispatchSelection, useCoordinatorDispatchBoardPage } from './useCoordinatorDispatchBoardPage'

type Props = {
  todayOverrideIso?: string
}

const DISPATCH_LANE_COLUMN_WIDTH = 192
const DISPATCH_DAY_COLUMN_MIN_WIDTH = 176

export function CoordinatorDispatchBoardPage({ todayOverrideIso }: Props) {
  const { t, language } = useI18n()
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'
  const isMobile = useIsMobile()
  const state = useCoordinatorDispatchBoardPage(todayOverrideIso)
  const rangeLabel = formatDispatchRange(state.anchorIso, state.viewModel.days.length, locale)

  return (
    <main
      className="grid min-h-[calc(100vh-64px)] w-full gap-3 bg-surface2 px-3 py-3 text-ink md:px-5"
      data-testid="orders-v2-dispatch-board"
    >
      <header className="flex min-w-0 flex-col gap-3 rounded-surface border border-border bg-surface px-3 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-muted">{t('ordersV2.coordinatorDispatchBoard.kicker')}</p>
          <h1 className="truncate text-xl font-semibold text-ink">{t('ordersV2.coordinatorDispatchBoard.title')}</h1>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex min-h-9 items-center gap-2 rounded-surface border border-border bg-surface2 px-3 text-sm font-medium text-muted">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {rangeLabel}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={state.showPrevious}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {t('ordersV2.coordinatorDispatchBoard.nav.previous')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={state.showToday}>
            {t('ordersV2.coordinatorDispatchBoard.nav.today')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={state.showNext}>
            {t('ordersV2.coordinatorDispatchBoard.nav.next')}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {state.errorKey ? (
        <div className="rounded-surface border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t(state.errorKey)}
        </div>
      ) : null}

      <ReactionStrip
        viewModel={state.viewModel}
        activeReactionFilter={state.activeReactionFilter}
        t={t}
        onSelectReactionFilter={state.selectReactionFilter}
      />
      <DayHeatmap
        viewModel={state.viewModel}
        locale={locale}
        t={t}
        onDayClick={(dayIso) => scrollDispatchColumnIntoView(dayIso)}
      />

      {state.isLoading ? (
        <div className="rounded-surface border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
          {t('ordersV2.coordinatorDispatchBoard.loading')}
        </div>
      ) : (
        <DispatchGrid viewModel={state.viewModel} locale={locale} t={t} onSelectOrder={state.selectOrder} />
      )}

      <OrderActionPanel
        action={state.selectedAction}
        selection={state.selection}
        isMobile={isMobile}
        t={t}
        onClose={state.closeSelection}
      />
    </main>
  )
}

function ReactionStrip({
  viewModel,
  activeReactionFilter,
  t,
  onSelectReactionFilter,
}: {
  viewModel: CoordinatorDispatchBoardVm
  activeReactionFilter: DispatchReactionId | null
  t: (key: string) => string
  onSelectReactionFilter: (reactionId: DispatchReactionId) => void
}) {
  return (
    <section
      className="flex min-w-0 flex-wrap gap-2 rounded-surface border border-border bg-surface px-3 py-2 shadow-sm"
      data-testid="orders-v2-dispatch-reaction-strip"
    >
      {viewModel.alerts.length === 0 ? (
        <span className="inline-flex min-h-8 items-center rounded-full border border-border bg-surface2 px-3 text-sm font-medium text-muted">
          {t(viewModel.neutralReactionKey)}
        </span>
      ) : viewModel.alerts.map((alert) => {
        const isActive = activeReactionFilter === alert.id
        return (
          <button
            key={alert.id}
            type="button"
            aria-pressed={isActive}
            className={cn(
              'inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              alert.tone === 'danger' && 'border-danger/30 bg-danger/10 text-danger',
              alert.tone === 'warning' && 'border-warning/30 bg-warning/10 text-warning',
              alert.tone === 'info' && 'border-info/30 bg-info/10 text-info',
              alert.tone === 'success' && 'border-success/30 bg-success/10 text-success',
              isActive && 'border-primary bg-primary/10 text-primary shadow-sm ring-2 ring-primary/40 ring-offset-1 ring-offset-surface',
            )}
            data-active={isActive ? 'true' : 'false'}
            data-testid={`orders-v2-dispatch-reaction-${alert.id}`}
            onClick={() => onSelectReactionFilter(alert.id)}
          >
            <span>{t(alert.labelKey)}</span>
            <span>{alert.count}</span>
          </button>
        )
      })}
    </section>
  )
}

function DayHeatmap({
  viewModel,
  locale,
  t,
  onDayClick,
}: {
  viewModel: CoordinatorDispatchBoardVm
  locale: string
  t: (key: string) => string
  onDayClick: (dayIso: string) => void
}) {
  return (
    <section className="styled-scrollbar overflow-x-auto rounded-surface border border-border bg-surface p-2 shadow-sm">
      <div className="grid min-w-[980px] gap-2" style={{ gridTemplateColumns: `repeat(${viewModel.days.length}, minmax(0, 1fr))` }}>
        {viewModel.days.map((day) => {
          const label = formatDispatchDay(day.iso, locale)
          return (
            <button
              type="button"
              key={day.iso}
              data-testid={`orders-v2-dispatch-day-${day.iso}`}
              className={cn(
                'grid min-h-16 gap-1 rounded-surface border px-2 py-2 text-left text-xs transition hover:bg-surface2',
                day.isToday ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted',
              )}
              onClick={() => onDayClick(day.iso)}
            >
              <span className="font-semibold text-ink">{label.weekday}</span>
              <span>{label.dayMonth}</span>
              <span className="font-semibold">{day.ordersCount}</span>
              {day.blockersCount > 0 ? (
                <span className="text-danger">{day.blockersCount} {t('ordersV2.coordinatorDispatchBoard.heatmap.blocks')}</span>
              ) : null}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function scrollDispatchColumnIntoView(dayIso: string) {
  document
    .getElementById(`orders-v2-dispatch-column-${dayIso}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
}

function DispatchGrid({
  viewModel,
  locale,
  t,
  onSelectOrder,
}: {
  viewModel: CoordinatorDispatchBoardVm
  locale: string
  t: (key: string) => string
  onSelectOrder: (item: OrdersV2CoordinatorPlannerItem) => void
}) {
  const gridMinWidth = DISPATCH_LANE_COLUMN_WIDTH + (viewModel.days.length * DISPATCH_DAY_COLUMN_MIN_WIDTH)
  const columns = `${DISPATCH_LANE_COLUMN_WIDTH}px repeat(${viewModel.days.length}, minmax(${DISPATCH_DAY_COLUMN_MIN_WIDTH}px, 1fr))`

  return (
    <section className="styled-scrollbar min-h-[420px] overflow-auto rounded-surface border border-border bg-surface shadow-sm">
      <div style={{ minWidth: gridMinWidth }} role="grid" aria-label={t('ordersV2.coordinatorDispatchBoard.gridLabel')}>
        <div className="sticky top-0 z-20 grid border-b border-border bg-surface" style={{ gridTemplateColumns: columns }} role="row">
          <div className="sticky left-0 z-30 border-r border-border bg-surface px-3 py-2 text-xs font-semibold uppercase text-muted">
            {t('ordersV2.coordinatorDispatchBoard.lanes.title')}
          </div>
          {viewModel.days.map((day) => {
            const label = formatDispatchDay(day.iso, locale)
            return (
              <div
                key={day.iso}
                id={`orders-v2-dispatch-column-${day.iso}`}
                className={cn(
                  'border-r border-border px-2 py-2 text-xs',
                  day.isToday ? 'bg-primary/10 text-primary' : 'bg-surface text-muted',
                )}
                role="columnheader"
              >
                <div className="font-semibold text-ink">{label.weekday}</div>
                <div>{label.dayMonth}</div>
              </div>
            )
          })}
        </div>

        {viewModel.lanes.map((lane) => (
          <div
            key={lane.laneId}
            className="grid min-h-[116px] border-b border-border last:border-b-0"
            style={{ gridTemplateColumns: columns }}
            role="row"
          >
            <div
              className="sticky left-0 z-10 grid content-start gap-1 border-r border-border bg-surface px-3 py-3"
              data-testid={`orders-v2-dispatch-lane-${lane.laneId}`}
              role="rowheader"
            >
              <span className="truncate text-sm font-semibold text-ink">{translateLaneLabel(lane.primaryLabel, t)}</span>
              <span className="truncate text-xs text-muted">{translateLaneLabel(lane.secondaryLabel, t)}</span>
              <span className="text-xs font-medium text-muted">{lane.totalOrders}</span>
            </div>
            {viewModel.days.map((day) => {
              const cell = viewModel.cells[dispatchCellKey(lane.laneId, day.iso)]
              return (
                <div
                  key={`${lane.laneId}-${day.iso}`}
                  className="grid min-h-[116px] content-start gap-1.5 border-r border-border bg-surface2/40 px-2 py-2"
                  data-testid={`orders-v2-dispatch-cell-${lane.laneId}-${day.iso}`}
                  role="gridcell"
                >
                  {cell.visibleItems.map((item) => (
                    <MicroOrderCard key={item.orderId} item={item} t={t} onClick={() => onSelectOrder(item)} />
                  ))}
                  {cell.overflowCount > 0 ? (
                    <span
                      className="inline-flex h-6 items-center justify-center rounded-full border border-border bg-surface px-2 text-xs font-semibold text-muted"
                      data-testid={`orders-v2-dispatch-cell-overflow-${lane.laneId}-${day.iso}`}
                    >
                      +{cell.overflowCount}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

function MicroOrderCard({
  item,
  t,
  onClick,
}: {
  item: OrdersV2CoordinatorPlannerItem
  t: (key: string) => string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={cn(
        'relative grid min-h-[72px] min-w-0 content-start gap-1 rounded-surface border bg-surface px-2.5 py-2 pr-6 text-left text-xs shadow-sm transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        badgeBorderClass(item.plannerBadge),
      )}
      data-testid={`orders-v2-dispatch-card-${item.orderId}`}
      onClick={onClick}
    >
      <span className={cn('absolute right-2 top-2 h-2 w-2 rounded-full', badgeDotClass(item.plannerBadge))} aria-label={t(badgeLabelKey(item.plannerBadge))} />
      <span
        className="min-w-0 whitespace-normal break-words pr-1 font-semibold leading-tight text-ink"
        data-testid={`orders-v2-dispatch-card-number-${item.orderId}`}
      >
        {item.orderNumber}
      </span>
      <span
        className="min-w-0 whitespace-normal break-words leading-tight text-muted"
        data-testid={`orders-v2-dispatch-card-location-${item.orderId}`}
      >
        {item.locationLabel}
      </span>
      {item.timeWindowLabel ? (
        <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-medium leading-tight text-muted">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="min-w-0 whitespace-normal break-words">{item.timeWindowLabel}</span>
        </span>
      ) : null}
    </button>
  )
}

function OrderActionPanel({
  selection,
  action,
  isMobile,
  t,
  onClose,
}: {
  selection: CoordinatorDispatchSelection | null
  action: CoordinatorDispatchOrderActionVm | null
  isMobile: boolean
  t: (key: string) => string
  onClose: () => void
}) {
  return (
    <Sheet open={Boolean(selection)} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent
        side="right"
        className={cn(
          'overflow-y-auto p-0',
          isMobile ? 'inset-0 h-[100dvh] w-full max-w-none rounded-none sm:max-w-none' : 'w-[420px] sm:max-w-[420px]',
        )}
      >
        {selection ? (
          <div className="grid gap-4 p-5" data-testid="orders-v2-dispatch-order-panel" data-mode={isMobile ? 'mobile' : 'desktop'}>
            <SheetHeader className="pr-8 text-left">
              <SheetDescription>{t('ordersV2.coordinatorDispatchBoard.drawer.kicker')}</SheetDescription>
              <SheetTitle>{selection.item.orderNumber}</SheetTitle>
              <div className="grid gap-1 text-sm text-muted">
                <span>{selection.details?.location ?? selection.item.locationLabel}</span>
                <span>{selection.details?.executionDate ?? selection.item.executionDate}</span>
              </div>
            </SheetHeader>

            {selection.isLoading ? (
              <p className="rounded-surface border border-border bg-surface2 px-3 py-2 text-sm text-muted">
                {t('ordersV2.coordinatorDispatchBoard.drawer.loading')}
              </p>
            ) : null}
            {selection.errorKey ? (
              <p className="rounded-surface border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                {t(selection.errorKey)}
              </p>
            ) : null}
            {action ? <NextActionCard action={action} t={t} /> : null}
            {selection.timeline ? <BlockersList action={action} t={t} /> : null}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function NextActionCard({ action, t }: { action: CoordinatorDispatchOrderActionVm; t: (key: string) => string }) {
  return (
    <section className="grid gap-3 rounded-surface border border-primary/25 bg-primary/10 p-4">
      <div>
        <p className="text-xs font-semibold uppercase text-primary">{t('ordersV2.coordinatorDispatchBoard.drawer.nextStep')}</p>
        <h2 className="mt-1 text-lg font-semibold text-ink">{t(action.titleKey)}</h2>
        <p className="mt-1 text-sm text-muted">{t(action.descriptionKey)}</p>
      </div>
      <div className="grid gap-2">
        <Link
          to={action.primaryHref}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-surface bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90"
          data-testid="orders-v2-dispatch-primary-cta"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {t('ordersV2.coordinatorDispatchBoard.drawer.primaryCta')}
        </Link>
      </div>
    </section>
  )
}

function BlockersList({
  action,
  t,
}: {
  action: CoordinatorDispatchOrderActionVm | null
  t: (key: string) => string
}) {
  const blockerKeys = action?.blockerKeys ?? []
  const activeStepLabel = action ? t(action.titleKey) : '-'

  return (
    <section className="grid gap-2 rounded-surface border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-ink">{t('ordersV2.coordinatorDispatchBoard.drawer.blockers')}</h3>
      <p className="text-sm font-medium text-ink">
        {t('ordersV2.coordinatorDispatchBoard.drawer.currentStep').replace('{step}', activeStepLabel)}
      </p>
      {blockerKeys.length === 0 ? (
        <p className="text-sm text-muted">{t('ordersV2.coordinatorDispatchBoard.drawer.noBlockers')}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{t('ordersV2.coordinatorDispatchBoard.drawer.blockersIntro')}</p>
          <ul className="grid gap-2">
            {blockerKeys.map((key) => (
              <li key={key} className="rounded-surface border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
                {translateWithFallback(key, 'ordersV2.coordinatorDispatchBoard.blockers.unknown', t)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function translateLaneLabel(value: string, t: (key: string) => string): string {
  return value.startsWith('ordersV2.') ? t(value) : value
}

function translateWithFallback(key: string, fallbackKey: string, t: (key: string) => string): string {
  const translated = t(key)
  return translated === key ? t(fallbackKey) : translated
}

function badgeLabelKey(badge: OrdersV2CoordinatorPlannerBadge): string {
  return `ordersV2.coordinatorDispatchBoard.badges.${badge}`
}

function badgeBorderClass(badge: OrdersV2CoordinatorPlannerBadge): string {
  switch (badge) {
    case 'MissingDetails':
    case 'MissingEstimate':
      return 'border-warning/40'
    case 'WorkDocumentations':
    case 'Invoices':
      return 'border-info/40'
    case 'ReadyToStartExecution':
      return 'border-primary/40'
    case 'Completed':
    case 'Complete':
      return 'border-success/30'
    default:
      return 'border-border'
  }
}

function badgeDotClass(badge: OrdersV2CoordinatorPlannerBadge): string {
  switch (badge) {
    case 'MissingDetails':
    case 'MissingEstimate':
      return 'bg-warning'
    case 'WorkDocumentations':
    case 'Invoices':
      return 'bg-info'
    case 'ReadyToStartExecution':
      return 'bg-primary'
    case 'Completed':
    case 'Complete':
      return 'bg-success'
    default:
      return 'bg-muted'
  }
}
