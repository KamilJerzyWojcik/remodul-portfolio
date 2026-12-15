import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, BarChart3, AlertTriangle, CheckCircle, Clock, Filter, Scale } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { Button } from '../../shared/ui/Button'
import { Badge } from '../../shared/ui/Badge'
import { KpiCard, KpiStrip } from '../../shared/ui/KpiCard'
import { useAuth } from '../auth/AuthProvider'
import { listOrderV2CoordinatorCroBoard, type OrdersV2CoordinatorCroBoard } from './ordersV2Api'

function isCoordinatorCroPending(status: OrdersV2CoordinatorCroBoard['rows'][number]['status']) {
  return status === 'deferred_to_coordinator'
}

type DatePreset = 'today' | '7days' | '14days' | '30days' | 'custom'

export function OrdersV2CoordinatorCroPage({
  todayOverrideIso,
}: {
  todayOverrideIso?: string
}) {
  const { t } = useI18n()
  const { session } = useAuth()
  const todayIso = todayOverrideIso ?? formatDateIso(new Date())
  const [from, setFrom] = useState(todayIso)
  const [to, setTo] = useState(addDaysIso(todayIso, 13))
  const [appliedRange, setAppliedRange] = useState({ from: todayIso, to: addDaysIso(todayIso, 13) })
  const [board, setBoard] = useState<OrdersV2CoordinatorCroBoard>({ rows: [], summary: { totalKg: '0' } })
  const [loading, setLoading] = useState(Boolean(session))
  const [error, setError] = useState<string | null>(null)
  const [activePreset, setActivePreset] = useState<DatePreset>('14days')
  const [showFilters, setShowFilters] = useState(false)

  // Calculate stats
  const stats = useMemo(() => {
    const pending = board.rows.filter(r => isCoordinatorCroPending(r.status)).length
    const completed = board.rows.filter(
      (row) => row.status === 'measured' || row.status === 'confirmed_by_coordinator',
    ).length
    const total = board.rows.length
    const totalKg = parseFloat(board.summary.totalKg) || 0

    return { pending, completed, total, totalKg }
  }, [board])

  // Apply date preset
  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset)
    let newFrom = todayIso
    let newTo = todayIso

    switch (preset) {
      case 'today':
        newFrom = todayIso
        newTo = todayIso
        break
      case '7days':
        newFrom = todayIso
        newTo = addDaysIso(todayIso, 6)
        break
      case '14days':
        newFrom = todayIso
        newTo = addDaysIso(todayIso, 13)
        break
      case '30days':
        newFrom = todayIso
        newTo = addDaysIso(todayIso, 29)
        break
      case 'custom':
        setShowFilters(true)
        return
    }

    setFrom(newFrom)
    setTo(newTo)
    setLoading(true)
    setError(null)
    setAppliedRange({ from: newFrom, to: newTo })
  }

  useEffect(() => {
    if (!session) {
      return
    }

    let cancelled = false

    listOrderV2CoordinatorCroBoard(appliedRange)
      .then((nextBoard) => {
        if (!cancelled) {
          setBoard(nextBoard)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('ordersV2.coordinatorCro.error')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [appliedRange, session])

  const presets: { id: DatePreset; label: string }[] = [
    { id: 'today', label: 'Dzis' },
    { id: '7days', label: '7 dni' },
    { id: '14days', label: '14 dni' },
    { id: '30days', label: '30 dni' },
    { id: 'custom', label: 'Wlasny zakres' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('ordersV2.coordinatorCro.title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('ordersV2.coordinatorCro.subtitle')}</p>
        </div>

        {/* Date range indicator */}
        <div className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-2">
          <Calendar className="h-4 w-4 text-muted" />
          <span className="text-sm font-medium text-ink">
            {appliedRange.from} - {appliedRange.to}
          </span>
        </div>
      </header>

      {/* KPI Cards */}
      <KpiStrip>
        <KpiCard
          label={t('ordersV2.coordinatorCro.totalLabel')}
          value={`${board.summary.totalKg} kg`}
          icon={<Scale className="h-4 w-4" />}
          tone="info"
          size="md"
        />
        <KpiCard
          label="Zlecenia"
          value={stats.total}
          icon={<BarChart3 className="h-4 w-4" />}
          tone="default"
          size="md"
        />
        <KpiCard
          label="Oczekujace"
          value={stats.pending}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={stats.pending > 0 ? 'warning' : 'default'}
          hasAlert={stats.pending > 0}
          size="md"
        />
        <KpiCard
          label="Zakonczone"
          value={stats.completed}
          icon={<CheckCircle className="h-4 w-4" />}
          tone="success"
          size="md"
        />
      </KpiStrip>

      {/* Date Filter Section */}
      <section className="rounded-control border border-border bg-surface p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Date presets */}
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  activePreset === preset.id
                    ? 'bg-primary text-white'
                    : 'bg-surface-2 text-muted hover:text-ink hover:bg-surface-2/80'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Custom filter toggle */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            testId="orders-v2-coordinator-cro-filters-toggle"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-2" />
            {showFilters ? 'Ukryj filtry' : 'Filtry'}
          </Button>
        </div>

        {/* Custom date range form */}
        {showFilters && (
          <form
            className="mt-4 flex flex-wrap items-end gap-3 pt-4 border-t border-border"
            onSubmit={(event) => {
              event.preventDefault()
              setActivePreset('custom')
              setLoading(true)
              setError(null)
              setAppliedRange({ from, to })
            }}
          >
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted">{t('common.from')}</label>
              <input
                data-testid="orders-v2-coordinator-cro-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="rounded-control border border-border bg-surface-2 px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted">{t('common.to')}</label>
              <input
                data-testid="orders-v2-coordinator-cro-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="rounded-control border border-border bg-surface-2 px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <Button
              type="submit"
              testId="orders-v2-coordinator-cro-apply"
              size="sm"
            >
              {t('ordersV2.coordinatorCro.apply')}
            </Button>
          </form>
        )}
      </section>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Clock className="h-5 w-5 animate-spin text-primary mr-2" />
          <span className="text-sm text-muted">{t('ordersV2.planning.loading')}</span>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="rounded-control border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </div>
      )}

      {/* Table */}
      {!loading && (
        <section
          data-testid="orders-v2-coordinator-cro-table"
          className="overflow-hidden rounded-control border border-border bg-surface"
        >
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-surface-2">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('ordersV2.coordinatorCro.columns.order')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('ordersV2.coordinatorCro.columns.date')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('ordersV2.coordinatorCro.columns.location')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('ordersV2.coordinatorCro.columns.status')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('ordersV2.coordinatorCro.columns.quantityKg')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {board.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center">
                      <Scale className="h-10 w-10 text-muted/50 mx-auto mb-3" />
                      <p className="text-sm font-medium text-muted">{t('ordersV2.coordinatorCro.empty')}</p>
                      <p className="text-xs text-muted/70 mt-1">Zmien zakres dat aby zobaczyc dane</p>
                    </td>
                  </tr>
                ) : (
                  board.rows.map((row) => {
                    const isPending = isCoordinatorCroPending(row.status)

                    return (
                      <tr
                        key={row.orderId}
                        data-testid={`orders-v2-coordinator-cro-row-${row.orderId}`}
                        className={`transition-colors ${
                          isPending
                            ? 'bg-amber-500/5 hover:bg-amber-500/10'
                            : 'hover:bg-surface-2/50'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <Link
                            className="text-sm font-semibold text-primary hover:underline underline-offset-2"
                            to={`/orders-v2/orders/${row.orderId}/work-documentation`}
                          >
                            {row.orderNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-sm text-ink">{row.executionDate}</td>
                        <td className="px-4 py-3 text-sm text-ink max-w-[200px] truncate">
                          {row.locationLabel}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                row.status === 'measured' || row.status === 'confirmed_by_coordinator'
                                  ? 'success'
                                  : isPending
                                    ? 'warning'
                                    : 'muted'
                              }
                              size="sm"
                            >
                              {t(`ordersV2.coordinatorCro.status.${row.status}`)}
                            </Badge>
                            {isPending && (
                              <span
                                data-testid={`orders-v2-coordinator-cro-row-action-${row.orderId}`}
                                className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                {t('ordersV2.coordinatorCro.actionRequired')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`text-sm font-semibold ${
                            isPending ? 'text-amber-600 dark:text-amber-400' : 'text-ink'
                          }`}>
                            {row.quantityKg ?? (isPending ? t('ordersV2.coordinatorCro.quantityPending') : '—')}
                            {row.quantityKg && <span className="text-muted ml-1">kg</span>}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table footer with summary */}
          {board.rows.length > 0 && (
            <div className="flex items-center justify-between bg-surface-2 px-4 py-3 border-t border-border">
              <span className="text-sm text-muted">
                {board.rows.length} zlecen w wybranym zakresie
              </span>
              <span className="text-sm font-semibold text-ink">
                Suma: <span data-testid="orders-v2-coordinator-cro-total" className="text-primary">{board.summary.totalKg} kg</span>
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function addDaysIso(iso: string, days: number): string {
  const value = new Date(`${iso}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return formatDateIso(value)
}

function formatDateIso(value: Date): string {
  return value.toISOString().slice(0, 10)
}
