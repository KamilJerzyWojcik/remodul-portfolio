import { useMemo, useState } from 'react'
import { ArrowRight, ClipboardList, Plus, Search } from 'lucide-react'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import { useI18n } from '../../../i18n/I18nProvider'
import type { OrdersV2ListItem } from '../ordersV2Api'
import {
  buildSpecialistWorkInboxRows,
  countSpecialistWorkInboxFilters,
  filterSpecialistWorkInboxRows,
  type SpecialistWorkInboxFilter,
  type SpecialistWorkInboxRow,
  type SpecialistWorkInboxStatusKind,
} from './specialistWorkInboxVm'

type SpecialistWorkInboxProps = {
  rows: OrdersV2ListItem[]
  isLoading: boolean
  errorMessage: string | null
  onCreateNew: () => void
  onOpenOrder: (orderId: string) => void
}

const FILTERS: SpecialistWorkInboxFilter[] = [
  'all',
  'requiresAction',
  'waitingCoordinator',
  'inProgress',
  'documents',
  'done',
]

function statusClass(statusKind: SpecialistWorkInboxStatusKind): string {
  if (statusKind === 'draft' || statusKind === 'missingSpecialistData') {
    return 'border-danger/30 bg-danger/10 text-danger'
  }

  if (
    statusKind === 'documents'
    || statusKind === 'awaitingModernizationProtocol'
    || statusKind === 'modernizationProtocolApproved'
  ) {
    return 'border-warning/30 bg-warning/10 text-warning'
  }

  if (statusKind === 'readyForExecution' || statusKind === 'inProgress') {
    return 'border-primary/30 bg-primary/10 text-primary'
  }

  if (statusKind === 'done' || statusKind === 'closed') {
    return 'border-success/30 bg-success/10 text-success'
  }

  return 'border-border bg-surface2 text-muted'
}

function formatExecutionDate(value: string, language: 'pl' | 'en'): string {
  const date = new Date(`${value}T00:00:00`)
  if (!Number.isFinite(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(language === 'pl' ? 'pl-PL' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function daysUntilSla(executionDate: string): number | null {
  const date = new Date(`${executionDate}T00:00:00`)
  if (!Number.isFinite(date.getTime())) {
    return null
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  date.setHours(0, 0, 0, 0)

  const daysToExecution = Math.floor((date.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
  return daysToExecution - 3
}

function formatSla(row: SpecialistWorkInboxRow, t: (key: string) => string): string {
  if (row.statusKind === 'done' || row.statusKind === 'closed' || row.statusKind === 'inProgress') {
    return t('ordersV2.specialistWorkInbox.sla.closed')
  }

  const days = daysUntilSla(row.executionDate)
  if (days === null) {
    return t('ordersV2.specialistWorkInbox.sla.unknown')
  }

  if (days > 0) {
    return `${t('ordersV2.specialistWorkInbox.sla.in')} ${days}${t('ordersV2.specialistWorkInbox.sla.daysSuffix')}`
  }

  if (days === 0) {
    return t('ordersV2.specialistWorkInbox.sla.today')
  }

  return t('ordersV2.specialistWorkInbox.sla.overdue')
}

function actorValue(label: string, t: (key: string) => string): string {
  return label || t('ordersV2.specialistWorkInbox.actor.notAssigned')
}

function RowAction({
  row,
  onOpenOrder,
  testId = 'orders-v2-specialist-open-details',
}: {
  row: SpecialistWorkInboxRow
  onOpenOrder: (orderId: string) => void
  testId?: string
}) {
  const { t } = useI18n()
  return (
    <Button
      type="button"
      size="sm"
      testId={testId}
      onClick={() => onOpenOrder(row.orderId)}
      className="w-full justify-center gap-2 sm:w-auto"
    >
      {t(row.nextActionLabelKey)}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}

function MobileCard({ row, onOpenOrder }: { row: SpecialistWorkInboxRow; onOpenOrder: (orderId: string) => void }) {
  const { language, t } = useI18n()
  return (
    <article
      data-testid={`orders-v2-specialist-work-inbox-card-${row.orderId}`}
      className="rounded-surface border border-border bg-surface p-4 shadow-subtle"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-semibold text-ink">{row.orderNumber}</div>
          <div className="mt-1 text-sm text-muted">{row.location || t('ordersV2.specialistWorkInbox.locationMissing')}</div>
        </div>
        <span className={`shrink-0 rounded-control border px-2.5 py-1 text-xs font-semibold ${statusClass(row.statusKind)}`}>
          {t(row.statusLabelKey)}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.date')}</dt>
          <dd className="mt-1 font-medium text-ink">{formatExecutionDate(row.executionDate, language)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.sla')}</dt>
          <dd className="mt-1 font-medium text-ink">{formatSla(row, t)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.missing')}</dt>
          <dd className="mt-1 text-ink">{t(row.missingLabelKey)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.createdBy')}</dt>
          <dd className="mt-1 text-ink">{actorValue(row.createdBySpecialistLabel, t)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.partner')}</dt>
          <dd className="mt-1 text-ink">{actorValue(row.partnerLabel, t)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.foreman')}</dt>
          <dd className="mt-1 text-ink">{actorValue(row.foremanLabel, t)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs uppercase text-muted">{t('ordersV2.specialistWorkInbox.columns.warehouseman')}</dt>
          <dd className="mt-1 text-ink">{actorValue(row.warehousemanLabel, t)}</dd>
        </div>
      </dl>
      <div className="mt-4">
        <RowAction row={row} onOpenOrder={onOpenOrder} testId="orders-v2-specialist-open-details-mobile" />
      </div>
    </article>
  )
}

export function SpecialistWorkInbox({ rows, isLoading, errorMessage, onCreateNew, onOpenOrder }: SpecialistWorkInboxProps) {
  const { language, t } = useI18n()
  const [activeFilter, setActiveFilter] = useState<SpecialistWorkInboxFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const inboxRows = useMemo(() => buildSpecialistWorkInboxRows(rows), [rows])
  const filterCounts = useMemo(() => countSpecialistWorkInboxFilters(inboxRows), [inboxRows])
  const visibleRows = useMemo(
    () => filterSpecialistWorkInboxRows(inboxRows, activeFilter, searchQuery),
    [activeFilter, inboxRows, searchQuery],
  )

  return (
    <div data-testid="orders-v2-specialist-work-inbox" className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">{t('ordersV2.specialistWorkInbox.title')}</h1>
          <p className="mt-1 text-sm text-muted">
            {visibleRows.length} {t('ordersV2.specialistWorkInbox.summaryVisible')} {inboxRows.length}
          </p>
        </div>
        <Button type="button" testId="orders-v2-specialist-new-order" onClick={onCreateNew} className="gap-2">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('ordersV2.dashboard.newOrder')}
        </Button>
      </header>

      <section className="rounded-surface border border-border bg-surface p-4 shadow-subtle">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-secondary p-1">
            {FILTERS.map((filter) => {
              const selected = activeFilter === filter
              return (
                <button
                  key={filter}
                  type="button"
                  data-testid={`orders-v2-specialist-filter-${filter}`}
                  onClick={() => setActiveFilter(filter)}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    selected ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span>{t(`ordersV2.specialistWorkInbox.filters.${filter}`)}</span>
                  <span
                    className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                      selected ? 'bg-primary/10 text-primary' : 'bg-border text-muted'
                    }`}
                  >
                    {filterCounts[filter]}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="relative w-full xl:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              id="specialist-work-inbox-search"
              testId="orders-v2-specialist-search"
              label={t('ordersV2.specialistWorkInbox.search.label')}
              placeholder={t('ordersV2.specialistWorkInbox.search.placeholder')}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-10"
            />
          </div>
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-surface border border-danger/30 bg-danger/10 p-4 text-sm text-danger" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-surface border border-dashed border-border bg-surface p-8 text-center text-muted">
          {t('ordersV2.specialistWorkInbox.loading')}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="rounded-surface border border-dashed border-border bg-surface p-8 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-ink">{t('ordersV2.specialistWorkInbox.empty.title')}</h2>
          <p className="mt-1 text-sm text-muted">{t('ordersV2.specialistWorkInbox.empty.description')}</p>
        </div>
      ) : (
        <>
          <div data-testid="orders-v2-specialist-work-inbox-table-wrapper" className="hidden overflow-x-auto rounded-surface border border-border bg-surface shadow-subtle xl:block">
            <table data-testid="orders-v2-specialist-work-inbox-table" className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-secondary text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.order')}</th>
                  <th data-testid="orders-v2-specialist-column-date" className="px-4 py-3 font-semibold">
                    {t('ordersV2.specialistWorkInbox.columns.date')}
                  </th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.status')}</th>
                  <th data-testid="orders-v2-specialist-column-missing" className="px-4 py-3 font-semibold">
                    {t('ordersV2.specialistWorkInbox.columns.missing')}
                  </th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.createdBy')}</th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.partner')}</th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.foreman')}</th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.warehouseman')}</th>
                  <th className="px-4 py-3 font-semibold">{t('ordersV2.specialistWorkInbox.columns.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleRows.map((row) => (
                  <tr
                    key={row.orderId}
                    data-testid="orders-v2-specialist-work-inbox-row"
                    data-order-id={row.orderId}
                    data-status-kind={row.statusKind}
                    className="align-top"
                  >
                    <td className="px-4 py-4">
                      <div data-testid={`orders-v2-specialist-work-inbox-row-${row.orderId}`} className="font-semibold text-ink">
                        {row.orderNumber}
                      </div>
                      <div className="mt-1 max-w-[220px] truncate text-xs text-muted">{row.location || t('ordersV2.specialistWorkInbox.locationMissing')}</div>
                    </td>
                    <td className="px-4 py-4 text-ink">
                      <div>{formatExecutionDate(row.executionDate, language)}</div>
                      <div data-testid="orders-v2-specialist-sla-badge" className="mt-1 text-xs text-muted">
                        {formatSla(row, t)}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex rounded-control border px-2.5 py-1 text-xs font-semibold ${statusClass(row.statusKind)}`}>
                        {t(row.statusLabelKey)}
                      </span>
                    </td>
                    <td data-testid="orders-v2-specialist-missing" className="px-4 py-4 text-ink">
                      {t(row.missingLabelKey)}
                    </td>
                    <td data-testid="orders-v2-specialist-created-by" className="px-4 py-4 text-ink">
                      {actorValue(row.createdBySpecialistLabel, t)}
                    </td>
                    <td data-testid="orders-v2-specialist-partner" className="px-4 py-4 text-ink">
                      {actorValue(row.partnerLabel, t)}
                    </td>
                    <td data-testid="orders-v2-specialist-foreman" className="px-4 py-4 text-ink">
                      {actorValue(row.foremanLabel, t)}
                    </td>
                    <td data-testid="orders-v2-specialist-warehouseman" className="px-4 py-4 text-ink">
                      {actorValue(row.warehousemanLabel, t)}
                    </td>
                    <td className="px-4 py-4">
                      <RowAction row={row} onOpenOrder={onOpenOrder} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div data-testid="orders-v2-specialist-work-inbox-cards" className="grid gap-3 xl:hidden">
            {visibleRows.map((row) => (
              <MobileCard key={row.orderId} row={row} onOpenOrder={onOpenOrder} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
