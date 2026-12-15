import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { useActorInboxRealtimeRefresh } from './realtime/useActorInboxRealtimeRefresh'
import { formatLocalDateTimeToMinute } from '../../shared/services/timeService'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { isApiError } from '../auth/authErrors'
import type { OrdersRole } from '../auth/authApi'
import * as ordersV2Api from './ordersV2Api'
import type { OrdersV2DashboardRow } from './dashboardPresentation'
import { enrichAndSortDashboardRows } from './dashboardPresentation'
import { SpecialistWorkInbox } from './specialist-work-inbox/SpecialistWorkInbox'
import {
  Plus,
  Search,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  FileText,
  Calendar,
  ChevronRight,
} from 'lucide-react'
import { cn } from '../../lib/utils'

// ============================================================================
// Types
// ============================================================================

type DashboardFilter = 'all' | 'requiresAction' | 'overdue' | 'inProgress' | 'closed' | 'exceptions' | 'invoiceChecklist'

const BUSINESS_STATUS_PRESENTATION_KEYS: Record<ordersV2Api.OrdersV2BusinessStatus, string> = {
  Draft: 'ordersV2.presentation.businessStatus.Draft',
  DoUzupelnienia: 'ordersV2.presentation.businessStatus.DoUzupelnienia',
  Gotowe72h: 'ordersV2.presentation.businessStatus.Gotowe72h',
  Kara72h: 'ordersV2.presentation.businessStatus.Kara72h',
  WRealizacji: 'ordersV2.presentation.businessStatus.WRealizacji',
  WystawianieFaktury: 'ordersV2.presentation.businessStatus.WystawianieFaktury',
  FakturaWystawiona: 'ordersV2.presentation.businessStatus.FakturaWystawiona',
  Zamkniete: 'ordersV2.presentation.businessStatus.Zamkniete',
  Odwolane: 'ordersV2.presentation.businessStatus.Odwolane',
}

const BUSINESS_STATUS_VALUES: Set<ordersV2Api.OrdersV2BusinessStatus> = new Set<ordersV2Api.OrdersV2BusinessStatus>([
  'Draft',
  'DoUzupelnienia',
  'Gotowe72h',
  'Kara72h',
  'WRealizacji',
  'WystawianieFaktury',
  'FakturaWystawiona',
  'Zamkniete',
  'Odwolane',
])

// ============================================================================
// Helpers
// ============================================================================

function pageTestId(ordersRole: OrdersRole): string {
  switch (ordersRole) {
    case 'Specjalista':
      return 'orders-v2-dashboard-specialist'
    case 'Koordynator':
      return 'orders-v2-dashboard-coordinator'
    case 'Podwykonawca':
      return 'orders-v2-subcontractor-dashboard'
    default:
      return 'orders-v2-dashboard'
  }
}

function requiresActionForRole(
  row: ordersV2Api.OrdersV2ListItem,
  ordersRole: 'Specjalista' | 'Koordynator' | 'Podwykonawca',
): boolean {
  switch (ordersRole) {
    case 'Specjalista':
      return row.businessStatus === 'Draft'
        || row.businessStatus === 'DoUzupelnienia'
        || row.businessStatus === 'Gotowe72h'
        || row.businessStatus === 'Kara72h'
    case 'Koordynator':
      return row.businessStatus === 'DoUzupelnienia'
        || row.businessStatus === 'Gotowe72h'
        || row.businessStatus === 'WRealizacji'
        || row.businessStatus === 'WystawianieFaktury'
        || row.businessStatus === 'FakturaWystawiona'
    case 'Podwykonawca':
      return row.crewStatus !== 'Completed'
    default:
      return row.requiresAction
  }
}

function getSlaColor(slaLabel: string): 'success' | 'warning' | 'error' | 'muted' {
  // Parse SLA like "T-72h za 3 d" or "7d"
  const match = slaLabel.match(/(\d+)\s*d/)
  if (!match) return 'muted'
  const days = parseInt(match[1], 10)
  if (days <= 1) return 'error'
  if (days <= 3) return 'warning'
  return 'success'
}

function getStatusVariant(status: string): 'default' | 'success' | 'warning' | 'error' | 'info' {
  switch (status) {
    case 'Draft':
      return 'default'
    case 'DoUzupelnienia':
    case 'Gotowe72h':
      return 'warning'
    case 'Kara72h':
      return 'error'
    case 'WRealizacji':
      return 'info'
    case 'Zamkniete':
    case 'FakturaWystawiona':
      return 'success'
    default:
      return 'default'
  }
}

// ============================================================================
// Sub-components
// ============================================================================

interface FilterTabsProps {
  filters: Array<{ key: DashboardFilter; label: string; count: number }>
  activeFilter: DashboardFilter
  onFilterChange: (filter: DashboardFilter) => void
}

function FilterTabs({ filters, activeFilter, onFilterChange }: FilterTabsProps) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-secondary p-1">
      {filters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          data-testid={`orders-v2-filter-${filter.key}`}
          onClick={() => onFilterChange(filter.key)}
          className={cn(
            'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
            activeFilter === filter.key
              ? 'bg-surface text-ink shadow-sm'
              : 'text-muted hover:text-ink'
          )}
        >
          <span>{filter.label}</span>
          <span
            className={cn(
              'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold',
              activeFilter === filter.key
                ? 'bg-primary/10 text-primary'
                : 'bg-border text-muted'
            )}
          >
            {filter.count}
          </span>
        </button>
      ))}
    </div>
  )
}

interface SlaBadgeProps {
  label: string
}

function SlaBadge({ label }: SlaBadgeProps) {
  const color = getSlaColor(label)
  return (
    <span
      data-testid="orders-v2-sla-badge"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        color === 'success' && 'bg-success/10 text-success',
        color === 'warning' && 'bg-warning/10 text-warning',
        color === 'error' && 'bg-error/10 text-error',
        color === 'muted' && 'bg-surface-secondary text-muted'
      )}
    >
      <Clock className="h-3 w-3" />
      {label}
    </span>
  )
}

interface StatusBadgeProps {
  status: string
  label: string
}

function StatusBadge({ status, label }: StatusBadgeProps) {
  const variant = getStatusVariant(status)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        variant === 'default' && 'bg-surface-secondary text-muted',
        variant === 'success' && 'bg-success/10 text-success',
        variant === 'warning' && 'bg-warning/10 text-warning',
        variant === 'error' && 'bg-error/10 text-error',
        variant === 'info' && 'bg-primary/10 text-primary'
      )}
    >
      {variant === 'success' && <CheckCircle2 className="h-3 w-3" />}
      {variant === 'warning' && <AlertTriangle className="h-3 w-3" />}
      {variant === 'error' && <AlertTriangle className="h-3 w-3" />}
      {variant === 'info' && <Loader2 className="h-3 w-3" />}
      {variant === 'default' && <FileText className="h-3 w-3" />}
      {label}
    </span>
  )
}

interface EmptyStateProps {
  onCreateNew?: () => void
}

function EmptyState({ onCreateNew }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-secondary">
        <Calendar className="h-8 w-8 text-muted" />
      </div>
      <h3 className="mt-4 text-lg font-medium text-ink">Brak zlecen</h3>
      <p className="mt-1 text-sm text-muted">
        Nie znaleziono zlecen spełniających kryteria.
      </p>
      {onCreateNew && (
        <Button
          type="button"
          variant="primary"
          onClick={onCreateNew}
          className="mt-6"
        >
          <Plus className="mr-2 h-4 w-4" />
          Nowe zlecenie
        </Button>
      )}
    </div>
  )
}

interface CoordinatorOrderCardsProps {
  rows: OrdersV2DashboardRow[]
  onOpen: (orderId: string) => void
  t: (key: string) => string
}

function CoordinatorOrderCards({ rows, onOpen, t }: CoordinatorOrderCardsProps) {
  return (
    <div data-testid="orders-v2-coordinator-order-cards" className="grid gap-3 xl:hidden">
      {rows.map((row) => (
        <article
          key={row.orderId}
          data-testid={`orders-v2-coordinator-order-card-${row.orderId}`}
          className="min-w-0 rounded-surface border border-border bg-surface p-4 shadow-sm"
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-ink">{row.orderNumber}</h2>
              <p className="mt-1 text-sm text-muted">{row.executionDate}</p>
            </div>
            <SlaBadge label={row.slaLabel} />
          </div>

          <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
            <CoordinatorOrderCardField label={t('ordersV2.dashboard.columns.status')}>
              <StatusBadge status={row.businessStatus} label={row.primaryStatusLabel} />
            </CoordinatorOrderCardField>
            <CoordinatorOrderCardField label={t('ordersV2.dashboard.columns.nextAction')}>
              <span className="text-sm font-medium text-ink">{row.nextActionLabel}</span>
            </CoordinatorOrderCardField>
            <CoordinatorOrderCardField label={t('ordersV2.dashboard.columns.crewSummary')}>
              <span className="text-sm text-ink">{row.crewSummaryLabel}</span>
            </CoordinatorOrderCardField>
            <CoordinatorOrderCardField label={t('ordersV2.dashboard.columns.blocker')}>
              <span className="text-sm text-muted">{row.blockerLabel}</span>
            </CoordinatorOrderCardField>
          </div>

          <div className="mt-4">
            <Button
              type="button"
              variant="primary"
              size="sm"
              testId="orders-v2-open-details"
              onClick={() => onOpen(row.orderId)}
              className="w-full justify-between"
            >
              <span className="truncate">{row.nextActionLabel}</span>
              <ChevronRight className="ml-2 h-4 w-4 shrink-0" />
            </Button>
          </div>
        </article>
      ))}
    </div>
  )
}

function CoordinatorOrderCardField({
  children,
  label,
}: {
  children: ReactNode
  label: string
}) {
  return (
    <div className="min-w-0 rounded-surface border border-border bg-surface2 px-3 py-2">
      <div className="truncate text-xs font-semibold uppercase text-muted">{label}</div>
      <div className="mt-1 min-w-0">{children}</div>
    </div>
  )
}

// ============================================================================
// Main Component
// ============================================================================

export function OrdersV2DashboardPage({ ordersRole }: { ordersRole: 'Specjalista' | 'Koordynator' | 'Podwykonawca' }) {
  const { t, language } = useI18n()
  const navigate = useNavigate()
  const [activeFilter, setActiveFilter] = useState<DashboardFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [allRows, setAllRows] = useState<OrdersV2DashboardRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useAbortableEffect((signal) => {
    const load = async () => {
      setIsLoading(true)
      const items = await ordersV2Api.listOrdersV2()

      if (signal.aborted) return
      setAllRows(enrichAndSortDashboardRows(items, ordersRole))
      setError(null)
      setIsLoading(false)
    }

    load().catch((err: unknown) => {
      if (signal.aborted) return
      if (isApiError(err)) {
        setError(err.code ?? 'UNKNOWN_ERROR')
      } else {
        setError('UNKNOWN_ERROR')
      }
      setAllRows([])
      setIsLoading(false)
    })
  }, [ordersRole])

  const refreshDashboardFromRealtime = useCallback(async () => {
    const items = await ordersV2Api.listOrdersV2()
    setAllRows(enrichAndSortDashboardRows(items, ordersRole))
    setError(null)
  }, [ordersRole])

  useActorInboxRealtimeRefresh(refreshDashboardFromRealtime)

  const title = useMemo(() => {
    switch (ordersRole) {
      case 'Specjalista':
        return t('ordersV2.dashboard.titleSpecialist')
      case 'Koordynator':
        return t('ordersV2.dashboard.titleCoordinatorInbox')
      case 'Podwykonawca':
        return t('ordersV2.dashboard.titleSubcontractor')
      default:
        return t('ordersV2.dashboard.titleDefault')
    }
  }, [ordersRole, t])

  // Calculate filter counts
  const filterCounts = useMemo(() => {
    const source = allRows ?? []
    const now = new Date()
    now.setHours(0, 0, 0, 0)

    return {
      all: source.length,
      requiresAction: source.filter((row) => requiresActionForRole(row, ordersRole)).length,
      overdue: source.filter((row) => {
        const date = new Date(row.executionDate)
        date.setHours(0, 0, 0, 0)
        return date < now && row.businessStatus !== 'Zamkniete' && row.businessStatus !== 'Odwolane'
      }).length,
      inProgress: source.filter((row) => row.businessStatus === 'WRealizacji').length,
      closed: source.filter((row) => row.businessStatus === 'Zamkniete').length,
      exceptions: source.filter((row) => row.awaitingExceptionDecision).length,
      invoiceChecklist: source.filter((row) => row.formStage === 'WystawianieFaktury' && row.businessStatus !== 'Zamkniete').length,
    }
  }, [allRows, ordersRole])

  const rows = useMemo(() => {
    let source = allRows ?? []
    const now = new Date()
    now.setHours(0, 0, 0, 0)

    // Apply filter
    switch (activeFilter) {
      case 'requiresAction':
        source = source.filter((row) => requiresActionForRole(row, ordersRole))
        break
      case 'inProgress':
        source = source.filter((row) => row.businessStatus === 'WRealizacji')
        break
      case 'closed':
        source = source.filter((row) => row.businessStatus === 'Zamkniete')
        break
      case 'exceptions':
        source = source.filter((row) => row.awaitingExceptionDecision)
        break
      case 'invoiceChecklist':
        source = source.filter((row) => row.formStage === 'WystawianieFaktury' && row.businessStatus !== 'Zamkniete')
        break
      case 'overdue':
        source = source.filter((row) => {
          const date = new Date(row.executionDate)
          date.setHours(0, 0, 0, 0)
          return date < now && row.businessStatus !== 'Zamkniete' && row.businessStatus !== 'Odwolane'
        })
        break
    }

    // Apply search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      source = source.filter(
        (row) =>
          row.orderNumber.toLowerCase().includes(query)
      )
    }

    return source
  }, [activeFilter, allRows, ordersRole, searchQuery])

  const filters = useMemo(() => {
    const baseFilters: Array<{ key: DashboardFilter; label: string; count: number }> = [
      { key: 'all', label: t('ordersV2.dashboard.filters.all'), count: filterCounts.all },
      { key: 'requiresAction', label: t('ordersV2.dashboard.filters.requiresAction'), count: filterCounts.requiresAction },
      { key: 'overdue', label: t('ordersV2.dashboard.filters.overdue'), count: filterCounts.overdue },
      { key: 'inProgress', label: t('ordersV2.dashboard.filters.inProgress'), count: filterCounts.inProgress },
      { key: 'closed', label: t('ordersV2.dashboard.filters.closed'), count: filterCounts.closed },
    ]

    if (ordersRole === 'Koordynator') {
      baseFilters.push(
        { key: 'exceptions', label: t('ordersV2.dashboard.filters.exceptions'), count: filterCounts.exceptions },
        { key: 'invoiceChecklist', label: t('ordersV2.dashboard.filters.invoiceChecklist'), count: filterCounts.invoiceChecklist },
      )
    }

    return baseFilters
  }, [filterCounts, ordersRole, t])

  const showCreatedAtColumn = ordersRole === 'Specjalista'
  const showCrewStatusColumn = ordersRole === 'Podwykonawca'
  const showNextActionColumn = ordersRole === 'Podwykonawca' || ordersRole === 'Koordynator'
  const showBlockerColumn = ordersRole === 'Koordynator'
  const showCrewSummaryColumn = ordersRole === 'Koordynator'

  if (ordersRole === 'Specjalista') {
    return (
      <div data-testid={pageTestId(ordersRole)} className="space-y-6">
        <SpecialistWorkInbox
          rows={allRows ?? []}
          isLoading={isLoading}
          errorMessage={error}
          onCreateNew={() => navigate('/orders-v2/specialist/new')}
          onOpenOrder={(orderId) => navigate(`/orders-v2/orders/${orderId}`)}
        />
      </div>
    )
  }

  return (
    <div data-testid={pageTestId(ordersRole)} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">{title}</h1>
          <p className="mt-1 text-sm text-muted">
            {filterCounts.all} {filterCounts.all === 1 ? 'zlecenie' : 'zlecen'} w systemie
          </p>
        </div>

      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterTabs
            filters={filters}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
          />

          {/* Search */}
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="dashboard-search"
              label="Szukaj zlecenia"
              placeholder="Szukaj zlecenia..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
      </Card>

      {/* Error */}
      {error && (
        <div data-testid="orders-v2-error" role="alert" className="rounded-lg border border-error/30 bg-error/5 p-4 text-sm text-error">
          {error}
        </div>
      )}

      {/* Orders */}
      {isLoading ? (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </Card>
      ) : rows.length === 0 ? (
        <Card className="overflow-hidden p-0">
          <EmptyState
            onCreateNew={undefined}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {ordersRole === 'Koordynator' ? (
            <CoordinatorOrderCards rows={rows} onOpen={(rowOrderId) => navigate(`/orders-v2/orders/${rowOrderId}`)} t={t} />
          ) : null}
          <Card
            testId="orders-v2-table-wrapper"
            className={cn('overflow-hidden p-0', ordersRole === 'Koordynator' && 'hidden xl:block')}
          >
          <div className="overflow-x-auto">
            <table data-testid="orders-v2-table" className="min-w-full">
              <thead>
                <tr className="border-b border-border bg-surface-secondary">
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                    {t('ordersV2.dashboard.columns.number')}
                  </th>
                  {showCreatedAtColumn && (
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                      {t('ordersV2.dashboard.columns.createdAt')}
                    </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                    {t('ordersV2.dashboard.columns.executionDate')}
                  </th>
                  <th data-testid="orders-v2-column-sla" className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                    {t('ordersV2.dashboard.columns.sla')}
                  </th>
                  {showBlockerColumn && (
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                      {t('ordersV2.dashboard.columns.blocker')}
                    </th>
                  )}
                  {showCrewSummaryColumn && (
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                      {t('ordersV2.dashboard.columns.crewSummary')}
                    </th>
                  )}
                  {showCrewStatusColumn && (
                    <th data-testid="orders-v2-column-crew-status" className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                      {t('ordersV2.dashboard.columns.crewStatus')}
                    </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                    {t('ordersV2.dashboard.columns.status')}
                  </th>
                  {showNextActionColumn && (
                    <th data-testid="orders-v2-column-next-action" className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted">
                      {t('ordersV2.dashboard.columns.nextAction')}
                    </th>
                  )}
                  <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-muted">
                    {t('ordersV2.dashboard.columns.action')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr
                    key={row.orderId}
                    data-testid="orders-v2-row"
                    data-order-id={row.orderId}
                    data-status={row.businessStatus}
                    data-priority={row.priorityLabel}
                    data-next-action={row.nextActionLabel}
                    data-crew-status={row.crewStatusLabel}
                    data-created-at={row.createdAt}
                    data-primary-status={row.primaryStatusLabel}
                    data-blocker={row.blockerLabel}
                    data-crew-summary={row.crewSummaryLabel}
                    className="group hover:bg-surface-secondary/50 transition-colors"
                  >
                    <td className="px-4 py-4">
                      <span className="font-medium text-ink">{row.orderNumber}</span>
                    </td>
                    {showCreatedAtColumn && (
                      <td className="px-4 py-4 text-sm text-muted">
                        {formatLocalDateTimeToMinute(row.createdAt, language) || row.createdAt}
                      </td>
                    )}
                    <td className="px-4 py-4 text-sm text-ink">{row.executionDate}</td>
                    <td className="px-4 py-4">
                      <SlaBadge label={row.slaLabel} />
                    </td>
                    {showBlockerColumn && (
                      <td className="px-4 py-4 text-sm text-muted">{row.blockerLabel}</td>
                    )}
                    {showCrewSummaryColumn && (
                      <td className="px-4 py-4 text-sm text-muted">{row.crewSummaryLabel}</td>
                    )}
                    {showCrewStatusColumn && (
                      <td className="px-4 py-4">
                        <span data-testid="orders-v2-row-crew-status" className="text-sm text-ink">
                          {row.crewStatusLabel}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-4">
                      <StatusBadge
                        status={row.businessStatus}
                        label={
                          ordersRole === 'Koordynator'
                            ? row.primaryStatusLabel
                            : BUSINESS_STATUS_VALUES.has(row.statusLabel as ordersV2Api.OrdersV2BusinessStatus)
                            ? t(BUSINESS_STATUS_PRESENTATION_KEYS[row.statusLabel as ordersV2Api.OrdersV2BusinessStatus])
                            : row.statusLabel
                        }
                      />
                    </td>
                    {showNextActionColumn && (
                      <td className="px-4 py-4">
                        <span data-testid="orders-v2-next-action-label" className="text-sm text-muted">
                          {row.nextActionLabel}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-4 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        testId="orders-v2-open-details"
                        onClick={() => navigate(`/orders-v2/orders/${row.orderId}`)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        {row.nextActionLabel}
                        <ChevronRight className="ml-1 h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </Card>
        </div>
      )}
    </div>
  )
}
