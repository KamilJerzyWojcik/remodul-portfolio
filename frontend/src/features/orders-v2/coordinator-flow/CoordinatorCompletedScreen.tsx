import { ArrowLeft, Ban, CheckCircle2, Clock3, Eye, FileText, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../../lib/utils'
import type {
  OrdersV2CoordinatorTimeline,
  OrdersV2CoordinatorWarehousemanTaskSnapshot,
  OrdersV2CoordinatorWarehousemanTaskStatus,
  OrdersV2State,
} from '../ordersV2Api'
import {
  coordinatorOperationalStatusKey,
  coordinatorSealedWorkDocumentationPdfStatusKey,
  formatCoordinatorAmount,
} from './coordinatorFlowDisplay'

export function CoordinatorCompletedScreen({
  details,
  timeline,
  returnHref,
  overviewHref,
  documentsHref,
  t,
  language,
  isCancellingWarehousemanTask = false,
  warehousemanTaskErrorKey = null,
  onCancelWarehousemanTask,
}: {
  details: OrdersV2State
  timeline: OrdersV2CoordinatorTimeline
  returnHref: string
  overviewHref: string
  documentsHref: string
  t: (key: string) => string
  language: 'pl' | 'en'
  isCancellingWarehousemanTask?: boolean
  warehousemanTaskErrorKey?: string | null
  onCancelWarehousemanTask?: () => Promise<void> | void
}) {
  const missingValue = t('ordersV2.coordinatorFlow.values.missing')
  const crewLabel = timeline.coordinatorSnapshot.subcontractorName
    || timeline.coordinatorSnapshot.workers
    || missingValue
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'
  const warehousemanTask = timeline.executionSnapshot.warehousemanTask

  return (
    <div className="grid min-w-0 gap-5" data-testid="coordinator-flow-completed-screen">
      <section
        className="grid min-w-0 gap-4 rounded-surface border border-border bg-surface px-4 py-4 shadow-sm md:px-5"
        data-testid="coordinator-flow-completed-header"
      >
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="grid min-w-0 gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted">{t('ordersV2.coordinatorFlow.completed.kicker')}</p>
                <h1 className="text-2xl font-semibold text-ink md:text-3xl">
                  {t('ordersV2.coordinatorFlow.completed.title')}
                </h1>
              </div>
            </div>
            <p className="max-w-3xl text-sm text-muted">{t('ordersV2.coordinatorFlow.completed.description')}</p>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                className="rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-semibold text-success"
                data-testid="coordinator-flow-completed-status"
              >
                {t(coordinatorOperationalStatusKey(timeline, 'completed'))}
              </span>
              <span className="min-w-0 truncate rounded-full border border-border bg-surface2 px-3 py-1 text-xs font-semibold text-ink">
                {timeline.orderNumber}
              </span>
            </div>
          </div>

          <div className="grid min-w-0 gap-2 sm:grid-cols-3 lg:min-w-[440px]">
            <Link
              to={returnHref}
              className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-surface bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90"
              data-testid="coordinator-flow-completed-back-to-list"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{t('common.backToOrdersList')}</span>
            </Link>
            <Link
              to={documentsHref}
              className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-surface2"
              data-testid="coordinator-flow-completed-documents"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{t('ordersV2.coordinatorFlow.actions.openDocuments')}</span>
            </Link>
            <Link
              to={overviewHref}
              className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-surface2"
              data-testid="coordinator-flow-completed-overview"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{t('ordersV2.coordinatorFlow.actions.openOverview')}</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <CompletedSection title={t('ordersV2.coordinatorFlow.completed.sections.context')} testId="coordinator-flow-completed-context">
          <DetailRow label={t('ordersV2.coordinatorFlow.header.location')} value={details.location} />
          <DetailRow label={t('ordersV2.coordinatorFlow.header.executionDate')} value={formatDate(details.executionDate, undefined, locale)} />
          <DetailRow label={t('ordersV2.coordinatorFlow.completed.crew')} value={crewLabel} />
        </CompletedSection>

        <CompletedSection title={t('ordersV2.coordinatorFlow.completed.sections.settlement')} testId="coordinator-flow-completed-settlement">
          <DetailRow
            label={t('ordersV2.coordinatorFlow.completed.amount')}
            value={formatCoordinatorAmount(timeline.coordinatorSnapshot.estimatedAmount, language, missingValue)}
          />
          <DetailRow
            label={t('ordersV2.coordinatorFlow.completed.payment')}
            value={timeline.invoiceSnapshot.paymentCompleted ? t('common.yes') : t('common.no')}
          />
        </CompletedSection>

        <CompletedSection title={t('ordersV2.coordinatorFlow.completed.sections.documents')} testId="coordinator-flow-completed-documents-summary">
          <DetailRow label={t('ordersV2.coordinatorFlow.completed.workDocumentation')} value={t(coordinatorSealedWorkDocumentationPdfStatusKey(timeline))} />
          <DetailRow
            label={t('ordersV2.coordinatorFlow.completed.invoice')}
            value={timeline.invoiceSnapshot.invoiceIssued ? t('common.yes') : t('common.no')}
          />
        </CompletedSection>

        <CompletedSection title={t('ordersV2.coordinatorFlow.completed.sections.fieldWork')} testId="coordinator-flow-completed-field-work">
          <p className="text-sm font-medium text-ink">{t('ordersV2.coordinatorFlow.completed.fieldWorkDescription')}</p>
        </CompletedSection>

        {warehousemanTask ? (
          <CompletedSection title={t('ordersV2.coordinatorFlow.completed.warehouseman.title')} testId="coordinator-flow-completed-warehouseman-task">
            <WarehousemanTaskStatusPanel
              task={warehousemanTask}
              t={t}
              isCancelling={isCancellingWarehousemanTask}
              errorKey={warehousemanTaskErrorKey}
              onCancel={onCancelWarehousemanTask}
            />
          </CompletedSection>
        ) : null}
      </div>
    </div>
  )
}

function WarehousemanTaskStatusPanel({
  task,
  t,
  isCancelling,
  errorKey,
  onCancel,
}: {
  task: OrdersV2CoordinatorWarehousemanTaskSnapshot
  t: (key: string) => string
  isCancelling: boolean
  errorKey: string | null
  onCancel?: () => Promise<void> | void
}) {
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid min-w-0 gap-2">
          <span
            className={`inline-flex min-h-8 w-fit max-w-full items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold ${warehousemanTaskStatusClasses(task.status)}`}
            data-testid="coordinator-flow-completed-warehouseman-status"
          >
            <WarehousemanTaskIcon status={task.status} />
            <span className="truncate">{t(warehousemanTaskStatusKey(task.status))}</span>
          </span>
          <p className="text-sm text-muted">{t(warehousemanTaskDescriptionKey(task.status))}</p>
        </div>

        {task.canCancel && onCancel ? (
          <button
            type="button"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-surface border border-error/40 bg-surface px-4 py-2 text-sm font-semibold text-error shadow-sm transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            data-testid="coordinator-flow-cancel-warehouseman-task"
            disabled={isCancelling}
            onClick={() => {
              void onCancel()
            }}
          >
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {isCancelling
                ? t('ordersV2.coordinatorFlow.completed.warehouseman.cancelling')
                : t('ordersV2.coordinatorFlow.completed.warehouseman.cancel')}
            </span>
          </button>
        ) : null}
      </div>

      <DetailRow
        label={t('ordersV2.coordinatorFlow.completed.warehouseman.progress')}
        value={`${task.completedObjects}/${task.totalObjects}`}
        testId="coordinator-flow-completed-warehouseman-progress"
      />
      {errorKey ? (
        <p className="rounded-surface border border-error/30 bg-error/10 px-3 py-2 text-sm font-medium text-error">
          {t(errorKey)}
        </p>
      ) : null}
    </div>
  )
}

function WarehousemanTaskIcon({ status }: { status: OrdersV2CoordinatorWarehousemanTaskStatus }) {
  if (status === 'completed') return <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
  if (status === 'cancelled') return <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
  return <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
}

function warehousemanTaskStatusClasses(status: OrdersV2CoordinatorWarehousemanTaskStatus): string {
  if (status === 'completed') return 'border-success/30 bg-success/10 text-success'
  if (status === 'cancelled') return 'border-border bg-surface2 text-muted'
  return 'border-primary/30 bg-primary/10 text-primary'
}

function warehousemanTaskStatusKey(status: OrdersV2CoordinatorWarehousemanTaskStatus): string {
  if (status === 'completed') return 'ordersV2.coordinatorFlow.completed.warehouseman.status.completed'
  if (status === 'cancelled') return 'ordersV2.coordinatorFlow.completed.warehouseman.status.cancelled'
  return 'ordersV2.coordinatorFlow.completed.warehouseman.status.open'
}

function warehousemanTaskDescriptionKey(status: OrdersV2CoordinatorWarehousemanTaskStatus): string {
  if (status === 'completed') return 'ordersV2.coordinatorFlow.completed.warehouseman.description.completed'
  if (status === 'cancelled') return 'ordersV2.coordinatorFlow.completed.warehouseman.description.cancelled'
  return 'ordersV2.coordinatorFlow.completed.warehouseman.description.open'
}

function CompletedSection({
  title,
  testId,
  children,
}: {
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <section className="grid min-w-0 gap-3 rounded-surface border border-border bg-surface p-4 shadow-sm" data-testid={testId}>
      <h2 className="text-sm font-semibold uppercase text-muted">{title}</h2>
      <div className="grid min-w-0 gap-2">{children}</div>
    </section>
  )
}

function DetailRow({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="grid min-w-0 gap-1 border-t border-border/70 pt-2 first:border-t-0 first:pt-0" data-testid={testId}>
      <div className="text-xs font-semibold uppercase text-muted">{label}</div>
      <div className="min-w-0 break-words text-sm font-medium text-ink">{value}</div>
    </div>
  )
}
