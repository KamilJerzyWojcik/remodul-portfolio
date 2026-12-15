import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { Select } from '../../shared/ui/Select'
import { Badge } from '../../shared/ui/Badge'
import { KpiCard } from '../../shared/ui/KpiCard'
import { Calendar, Clock, AlertTriangle, Rocket, FileText } from 'lucide-react'
import { useIsMobile, useIsTablet } from '../../hooks/useMediaQuery'
import {
  addDays,
  formatDayNumber,
  formatWeekday,
} from './coordinator-planner/coordinatorPlannerDate'
import { useCoordinatorPlannerPage } from './coordinator-planner/useCoordinatorPlannerPage'
import { CoordinatorPlannerBoard } from './coordinator-planner/CoordinatorPlannerBoard'
import { CoordinatorPlannerDetailsDialog } from './coordinator-planner/CoordinatorPlannerDetailsSidebar'
import { CoordinatorPlannerHeader } from './coordinator-planner/CoordinatorPlannerHeader'
import { CoordinatorPlannerOrderSheet } from './coordinator-planner/CoordinatorPlannerOrderSheet'
import { type CoordinatorPlannerFilter } from './model/coordinatorPlanner'
import {
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  listOrderV2CoordinatorBoard,
  listWorkers,
} from './ordersV2Api'

const BOARD_DAYS_DESKTOP = 14
const BOARD_DAYS_TABLET = 7

export function OrdersV2CoordinatorPlannerPage({
  todayOverrideIso,
}: {
  todayOverrideIso?: string
}) {
  const { t, language } = useI18n()
  const navigate = useNavigate()

  // Responsive hooks
  const isMobile = useIsMobile()
  const isTablet = useIsTablet()

  // Sheet state for mobile order details
  const [sheetOpen, setSheetOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)

  const {
    todayIso,
    anchorIso,
    activeFilter,
    loading,
    error,
    plannerVm,
    detailsVm,
    selectedPreviewItem,
    selectedOrderForPanel,
    resolvedSelectedOrderId,
    detailsLoading,
    firstForemanLaneId,
    activeForemanLaneId,
    foremanOptions,
    scrollRequest,
    changeAnchor,
    selectFilter,
    selectForemanLane,
    selectOrder,
    requestScrollToDay,
  } = useCoordinatorPlannerPage({
    todayOverrideIso,
    listOrderV2CoordinatorBoard,
    listWorkers,
    getOrderV2,
    getOrderV2CoordinatorTimeline,
  })

  // Determine days to show based on viewport
  const daysToShow = useMemo(() => {
    if (isMobile) return BOARD_DAYS_TABLET
    if (isTablet) return BOARD_DAYS_TABLET
    return BOARD_DAYS_DESKTOP
  }, [isMobile, isTablet])

  // Range label for header
  const rangeLabel = `${t('common.from')} ${formatDayNumber(anchorIso, language)} ${t('common.to')} ${formatDayNumber(
    addDays(anchorIso, daysToShow - 1),
    language,
  )}`

  // Handle order selection - open sheet on mobile
  const handleSelectOrder = (orderId: string) => {
    selectOrder(orderId)
    if (isMobile) {
      setSheetOpen(true)
    } else {
      setDetailsOpen(true)
    }
  }

  // Handle primary action from sheet
  const handlePrimaryAction = () => {
    if (resolvedSelectedOrderId) {
      navigate(detailsVm.action?.openHref ?? `/orders-v2/orders/${resolvedSelectedOrderId}`)
    }
  }

  const selectedForemanLabel = activeForemanLaneId
    ? foremanOptions.find((option) => option.laneId === activeForemanLaneId)?.label ?? activeForemanLaneId
    : null

  return (
    <div className="space-y-4">
      {/* Responsive Header */}
      <CoordinatorPlannerHeader
        t={t}
        title={t('ordersV2.coordinatorPlanner.title')}
        subtitle={t('ordersV2.coordinatorPlanner.subtitle')}
        rangeLabel={rangeLabel}
        rangeTestId="orders-v2-coordinator-planner-range"
        onNavigatePrevious={() => changeAnchor(addDays(anchorIso, -daysToShow))}
        onNavigateToday={() => changeAnchor(todayIso)}
        onNavigateNext={() => changeAnchor(addDays(anchorIso, daysToShow))}
      />

      {/* Summary Strip */}
      <SummaryStrip
        t={t}
        summary={plannerVm.summary}
        activeFilter={activeFilter}
        onSelectFilter={selectFilter}
      />

      {/* Load Overview - Responsive */}
      <PlannerLoadOverview
        t={t}
        language={language}
        days={plannerVm.days}
        activeDayIso={scrollRequest?.iso ?? null}
        foremanOptions={foremanOptions}
        activeForemanLaneId={activeForemanLaneId}
        selectedForemanLabel={selectedForemanLabel}
        onSelectForemanLane={selectForemanLane}
        onSelectDay={requestScrollToDay}
        compact={isMobile}
      />

      {/* Error state */}
      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t(error)}
        </div>
      ) : null}

      {/* Main content area */}
      <div data-testid="orders-v2-coordinator-planner-main" className="space-y-4">
        <CoordinatorPlannerBoard
          t={t}
          language={language}
          days={plannerVm.days}
          unassignedByDay={plannerVm.unassignedByDay}
          foremanRows={plannerVm.foremanRows}
          firstForemanLaneId={firstForemanLaneId}
          selectedOrderId={resolvedSelectedOrderId}
          scrollRequest={scrollRequest}
          onSelectOrder={handleSelectOrder}
          daysToShow={daysToShow}
          compact={isMobile}
          loading={loading}
        />
      </div>

      {/* Mobile Order Sheet */}
      {isMobile && (
        <CoordinatorPlannerOrderSheet
          t={t}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          order={selectedOrderForPanel}
          previewItem={selectedPreviewItem}
          detailsVm={detailsVm}
          loading={detailsLoading}
          onPrimaryAction={handlePrimaryAction}
        />
      )}

      {!isMobile && (
        <CoordinatorPlannerDetailsDialog
          t={t}
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          order={selectedOrderForPanel}
          previewItem={selectedPreviewItem}
          detailsVm={detailsVm}
          loading={detailsLoading}
          onPrimaryAction={handlePrimaryAction}
        />
      )}
    </div>
  )
}

function SummaryStrip({
  t,
  summary,
  activeFilter,
  onSelectFilter,
}: {
  t: (key: string) => string
  summary: {
    today: number
    missingDetails: number
    missingEstimate: number
    readyToStartExecution: number
    invoices: number
  }
  activeFilter: CoordinatorPlannerFilter
  onSelectFilter: (filter: CoordinatorPlannerFilter) => void
}) {
  const items: Array<{
    testId: string
    filter: CoordinatorPlannerFilter
    labelKey: string
    value: number
    tone: 'default' | 'warning' | 'success' | 'info' | 'danger'
    icon: React.ReactNode
    hasAlert?: boolean
  }> = [
    {
      testId: 'orders-v2-coordinator-planner-summary-today',
      filter: 'today',
      labelKey: 'ordersV2.planning.kpi.today',
      value: summary.today,
      tone: 'default',
      icon: <Calendar className="h-4 w-4" />,
    },
    {
      testId: 'orders-v2-coordinator-planner-summary-missing-details',
      filter: 'missingDetails',
      labelKey: 'ordersV2.planning.kpi.missingDetails',
      value: summary.missingDetails,
      tone: 'warning',
      icon: <AlertTriangle className="h-4 w-4" />,
      hasAlert: summary.missingDetails > 0,
    },
    {
      testId: 'orders-v2-coordinator-planner-summary-missing-estimate',
      filter: 'missingEstimate',
      labelKey: 'ordersV2.planning.kpi.missingEstimate',
      value: summary.missingEstimate,
      tone: 'warning',
      icon: <Clock className="h-4 w-4" />,
      hasAlert: summary.missingEstimate > 0,
    },
    {
      testId: 'orders-v2-coordinator-planner-summary-ready-to-start-execution',
      filter: 'readyToStartExecution',
      labelKey: 'ordersV2.planning.kpi.readyToStartExecution',
      value: summary.readyToStartExecution,
      tone: 'info',
      icon: <Rocket className="h-4 w-4" />,
    },
    {
      testId: 'orders-v2-coordinator-planner-summary-invoices',
      filter: 'invoices',
      labelKey: 'ordersV2.planning.kpi.invoiced',
      value: summary.invoices,
      tone: 'success',
      icon: <FileText className="h-4 w-4" />,
    },
  ]

  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <KpiCard
          key={item.testId}
          testId={item.testId}
          label={t(item.labelKey)}
          value={item.value}
          icon={item.icon}
          tone={item.tone}
          size="sm"
          hasAlert={item.hasAlert}
          onClick={() => onSelectFilter(item.filter)}
          className={activeFilter === item.filter ? 'ring-2 ring-primary ring-offset-2' : ''}
        />
      ))}
    </section>
  )
}

function PlannerLoadOverview({
  t,
  language,
  days,
  activeDayIso,
  foremanOptions,
  activeForemanLaneId,
  selectedForemanLabel,
  onSelectForemanLane,
  onSelectDay,
  compact = false,
}: {
  t: (key: string) => string
  language: string
  days: Array<{
    iso: string
    isToday: boolean
    loadCount: number
    assignedCount: number
    unassignedCount: number
  }>
  activeDayIso: string | null
  foremanOptions: Array<{ laneId: string; label: string }>
  activeForemanLaneId: string
  selectedForemanLabel: string | null
  onSelectForemanLane: (laneId: string) => void
  onSelectDay: (iso: string) => void
  compact?: boolean
}) {
  const attentionDays = days.filter((day) => day.unassignedCount > 0)
  const totalUnassigned = attentionDays.reduce((sum, day) => sum + day.unassignedCount, 0)

  // Compact mode shows fewer days on smaller screens
  const visibleDays = compact ? days.slice(0, 7) : days

  return (
    <section
      data-testid="orders-v2-coordinator-planner-load-overview"
      className="rounded-lg border border-border bg-surface p-3 sm:p-4"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex w-full flex-col gap-2 lg:w-auto lg:min-w-[16rem]">
          <Select
            id="orders-v2-coordinator-planner-foreman-filter"
            testId="orders-v2-coordinator-planner-foreman-filter"
            label={t('ordersV2.coordinatorPlanner.filters.foreman')}
            value={activeForemanLaneId}
            className="bg-surface-2 font-medium"
            onChange={(event) => onSelectForemanLane(event.target.value)}
          >
            <option value="">{t('ordersV2.coordinatorPlanner.filters.foremanAll')}</option>
            {foremanOptions.map((option) => (
              <option key={option.laneId} value={option.laneId}>
                {option.label}
              </option>
            ))}
          </Select>
          {selectedForemanLabel ? (
            <Badge
              variant="outline"
              className="inline-flex items-center gap-2 self-start"
              data-testid="orders-v2-coordinator-planner-foreman-chip"
            >
              <span>{selectedForemanLabel}</span>
              <button
                type="button"
                data-testid="orders-v2-coordinator-planner-foreman-clear"
                className="text-muted hover:text-ink"
                onClick={() => onSelectForemanLane('')}
              >
                {t('ordersV2.planning.foremanFilter.clear')}
              </button>
            </Badge>
          ) : null}
        </div>

        {totalUnassigned > 0 ? (
          <div
            data-testid="orders-v2-coordinator-planner-load-alert"
            className="rounded-lg border border-warning/50 bg-warning/10 px-4 py-3 lg:max-w-[20rem]"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-warning">
              {t('ordersV2.coordinatorPlanner.load.attentionTitle')}
            </p>
            <p
              data-testid="orders-v2-coordinator-planner-load-alert-total"
              className="mt-1 text-sm font-semibold text-warning"
            >
              {totalUnassigned} {t('ordersV2.coordinatorPlanner.load.attentionSummary')}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {attentionDays.slice(0, compact ? 3 : undefined).map((day) => (
                <Badge
                  key={day.iso}
                  variant="warning"
                  size="sm"
                  data-testid={`orders-v2-coordinator-planner-load-alert-day-${day.iso}`}
                >
                  {formatDayNumber(day.iso, language)} ({day.unassignedCount})
                </Badge>
              ))}
              {compact && attentionDays.length > 3 && (
                <Badge variant="outline" size="sm">
                  +{attentionDays.length - 3}
                </Badge>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Day grid - larger cards with better touch targets */}
      <div className={`mt-4 grid gap-3 ${
        compact
          ? 'grid-cols-2 sm:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
      }`}>
        {visibleDays.map((day) => {
          const hasUnassigned = day.unassignedCount > 0
          const isSelected = activeDayIso === day.iso

          return (
            <button
              type="button"
              key={day.iso}
              data-testid={`orders-v2-coordinator-planner-load-cell-${day.iso}`}
              data-has-orders={String(day.loadCount > 0)}
              className={`group relative rounded-control border p-4 text-left transition-all min-h-[7rem] shadow-sm ${
                hasUnassigned
                  ? 'border-amber-500 bg-amber-50 hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-500/15 dark:hover:bg-amber-500/20'
                  : day.isToday
                    ? 'border-primary bg-blue-50 hover:bg-blue-100 dark:border-primary/50 dark:bg-primary/15 dark:hover:bg-primary/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-primary/50 dark:border-border dark:bg-surface dark:hover:bg-surface-2'
              } ${
                isSelected ? 'ring-2 ring-primary ring-offset-2 dark:ring-offset-surface' : ''
              }`}
              onClick={() => onSelectDay(day.iso)}
            >
              {/* Header with day info */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted">
                    {formatWeekday(day.iso, language)}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-ink">
                    {formatDayNumber(day.iso, language)}
                  </p>
                </div>
                {day.isToday && (
                  <Badge variant="brand" size="sm" className="text-[10px]">
                    {t('ordersV2.planning.nav.today')}
                  </Badge>
                )}
              </div>

              {/* Main count - dark text for light mode contrast */}
              <p className={`mt-3 text-3xl font-bold ${
                hasUnassigned ? 'text-amber-900 dark:text-amber-200' : 'text-slate-900 dark:text-ink'
              }`}
              data-testid={`orders-v2-coordinator-planner-load-overview-day-load-${day.iso}`}
              data-activity-badge={String(day.loadCount > 0)}
              >
                {day.loadCount}
              </p>

              {/* Status indicators */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  day.assignedCount > 0
                    ? 'border-green-500 bg-green-100 text-green-800 dark:border-green-500/50 dark:bg-green-500/20 dark:text-green-300'
                    : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-surface-2 dark:text-muted'
                }`}>
                  {day.assignedCount} Obs.
                </span>
                {hasUnassigned && (
                  <span
                    data-testid={`orders-v2-coordinator-planner-load-unassigned-${day.iso}`}
                    className="inline-flex items-center gap-1 rounded-full border-2 border-amber-600 bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white dark:border-amber-400 dark:bg-amber-600 dark:text-white"
                  >
                    {day.unassignedCount} Nieobs.
                  </span>
                )}
              </div>

              {/* Hover indicator */}
              <div className="absolute inset-x-0 bottom-0 h-1 rounded-b-control bg-primary/0 transition-all group-hover:bg-primary/30" />
            </button>
          )
        })}
      </div>
    </section>
  )
}
