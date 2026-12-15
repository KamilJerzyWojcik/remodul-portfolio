import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { formatDate } from '../../../lib/utils'
import { ApiError } from '../../../shared/api/apiClient'
import { Card } from '../../../shared/ui/Card'
import {
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2State,
} from '../ordersV2Api'
import { formatOrdersV2ActivityDescription } from '../activityDescription'
import {
  coordinatorGeneratedWorkDocumentationPdfStatusKey,
  coordinatorForemanCroStatusKey,
  coordinatorForemanDuringStatusKey,
  coordinatorForemanEvidenceStatusKey,
  coordinatorOperationalStatusKey,
  workDocumentationApprovalStatusKey,
  coordinatorSealedWorkDocumentationPdfStatusKey,
  formatCoordinatorAmount,
  getCoordinatorForemanWorkflowSnapshot,
} from './coordinatorFlowDisplay'
import {
  coordinatorModernizationProtocolStatusKey,
  coordinatorStepTitleKey,
} from './coordinatorFlowText'
import {
  coordinatorOrderHref,
  resolveCoordinatorReturnTo,
} from './coordinatorFlowAnchors'
import { useCoordinatorOrderRealtime } from './useCoordinatorOrderRealtime'

type CoordinatorWarehouseObject = OrdersV2CoordinatorTimeline['coordinatorSnapshot']['warehouseDeliveryObjects'][number]

export function CoordinatorOrderOverviewPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const location = useLocation()
  const { t, language } = useI18n()
  const [timeline, setTimeline] = useState<OrdersV2CoordinatorTimeline | null>(null)
  const [details, setDetails] = useState<OrdersV2State | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!orderId) return
    const [nextTimeline, nextDetails] = await Promise.all([
      getOrderV2CoordinatorTimeline(orderId),
      getOrderV2(orderId),
    ])
    setTimeline(nextTimeline)
    setDetails(nextDetails)
  }, [orderId])

  useEffect(() => {
    let cancelled = false
    async function run() {
      setIsLoading(true)
      setErrorKey(null)
      try {
        await load()
      } catch (error) {
        if (!cancelled) setErrorKey(resolveErrorKey(error))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [load])

  useCoordinatorOrderRealtime(orderId, load, setErrorKey)

  if (!orderId) {
    return <OverviewMessage title={t('ordersV2.coordinatorFlow.errors.missingOrderId')} />
  }

  if (isLoading) {
    return <OverviewMessage title={t('ordersV2.coordinatorOverview.loading')} />
  }

  if (errorKey || !timeline || !details) {
    return <OverviewMessage title={t(errorKey ?? 'ordersV2.coordinatorFlow.errors.generic')} />
  }

  const foremanWorkflow = getCoordinatorForemanWorkflowSnapshot(timeline)
  const flowHref = coordinatorOrderHref(orderId, resolveCoordinatorReturnTo(location.search))
  const modernizationProtocolState = timeline.executionSnapshot.modernizationProtocol?.state ?? 'not-generated'

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-5 md:px-6" data-testid="coordinator-overview-page">
      <header className="grid gap-3 rounded-surface border border-border bg-surface px-4 py-4 shadow-sm">
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"
          to={flowHref}
          data-testid="coordinator-overview-back"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('ordersV2.coordinatorOverview.backToFlow')}
        </Link>
        <div>
          <p className="text-sm font-medium text-muted">{t('ordersV2.coordinatorOverview.kicker')}</p>
          <h1 className="text-2xl font-semibold text-ink md:text-3xl">{timeline.orderNumber}</h1>
        </div>
        <dl className="grid gap-3 sm:grid-cols-3">
          <DataTile label={t('ordersV2.coordinatorFlow.header.status')} value={t(coordinatorOperationalStatusKey(timeline, timeline.activeStepId))} />
          <DataTile label={t('ordersV2.coordinatorFlow.header.location')} value={details.location} />
          <DataTile label={t('ordersV2.coordinatorFlow.header.executionDate')} value={formatDate(details.executionDate, undefined, language === 'pl' ? 'pl-PL' : 'en-US')} />
        </dl>
      </header>

      <section className="grid gap-5">
        <ReadonlySection title={t('ordersV2.coordinatorOverview.specialist.title')} testId="coordinator-overview-specialist">
          <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={[
            [
              t('ordersV2.coordinatorFlow.labels.activityDescription'),
              formatOrdersV2ActivityDescription(timeline.specialistSnapshot.activityDescription, t),
            ],
            [t('ordersV2.coordinatorFlow.labels.keysLocation'), timeline.specialistSnapshot.keysLocation],
            [t('ordersV2.coordinatorFlow.labels.workGuidelines'), timeline.specialistSnapshot.workGuidelines],
            [t('ordersV2.coordinatorFlow.labels.copperInstallationScope'), timeline.specialistSnapshot.copperInstallationScope],
            [
              t('ordersV2.coordinatorFlow.labels.aggregatesLocation'),
              timeline.specialistSnapshot.aggregatesLocation
                || timeline.specialistSnapshot.aggregatesLocationAttachmentFileName
                || '',
            ],
            [t('ordersV2.coordinatorFlow.labels.transportNotes'), timeline.specialistSnapshot.itemsToWarehouse],
            [t('ordersV2.coordinatorFlow.labels.warehouseman'), timeline.specialistSnapshot.warehousemanName],
            [t('ordersV2.coordinatorFlow.labels.additionalInformation'), timeline.specialistSnapshot.additionalInformation],
          ]} />
        </ReadonlySection>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <ReadonlySection title={t('ordersV2.coordinatorOverview.coordinator.title')} testId="coordinator-overview-coordinator">
          <div className="grid gap-4">
            <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={[
              [t('ordersV2.coordinatorFlow.estimate.amountLabel'), formatCoordinatorAmount(timeline.coordinatorSnapshot.estimatedAmount, language, t('ordersV2.coordinatorFlow.values.missing'))],
              [t('ordersV2.coordinatorFlow.crew.foremanLabel'), timeline.coordinatorSnapshot.foreman],
              [t('ordersV2.coordinatorFlow.crew.workersLabel'), timeline.coordinatorSnapshot.workers],
              [t('ordersV2.coordinatorFlow.crew.subcontractorLabel'), timeline.coordinatorSnapshot.subcontractorName ?? ''],
              [t('ordersV2.coordinatorOverview.coordinator.cro'), timeline.coordinatorSnapshot.croRequired ? t('common.yes') : t('common.no')],
            ]} />
            <CoordinatorWarehouseObjects
              emptyText={t('ordersV2.coordinatorOverview.coordinator.warehouseObjectsEmpty')}
              objects={timeline.coordinatorSnapshot.warehouseDeliveryObjects}
              shouldShowEmpty={timeline.specialistSnapshot.warehouseTransportRequired}
              title={t('ordersV2.coordinatorOverview.coordinator.warehouseObjects')}
            />
          </div>
        </ReadonlySection>

        <ReadonlySection title={t('ordersV2.coordinatorOverview.foreman.title')} testId="coordinator-overview-foreman">
          <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={[
            [t('ordersV2.coordinatorOverview.foreman.beforeTitle'), t(coordinatorForemanEvidenceStatusKey(foremanWorkflow.before.status))],
            [t('ordersV2.coordinatorFlow.workDocumentation.foreman.photos'), String(foremanWorkflow.before.photosCount)],
            [t('ordersV2.coordinatorOverview.foreman.duringTitle'), t(coordinatorForemanDuringStatusKey(foremanWorkflow.during.status))],
            [t('ordersV2.coordinatorFlow.workDocumentation.foreman.objects'), String(foremanWorkflow.during.objectsCount)],
            [t('ordersV2.coordinatorFlow.workDocumentation.foreman.cro'), t(coordinatorForemanCroStatusKey(foremanWorkflow.during.croStatus))],
            [t('ordersV2.coordinatorOverview.foreman.afterTitle'), t(coordinatorForemanEvidenceStatusKey(foremanWorkflow.after.status))],
            [t('ordersV2.coordinatorFlow.workDocumentation.foreman.photos'), String(foremanWorkflow.after.photosCount)],
          ]} />
        </ReadonlySection>

        <ReadonlySection title={t('ordersV2.coordinatorOverview.execution.title')} testId="coordinator-overview-execution">
          <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={[
            [t('ordersV2.coordinatorOverview.execution.startedAt'), timeline.executionSnapshot.executionStartedAt ? formatDate(timeline.executionSnapshot.executionStartedAt, { dateStyle: 'short', timeStyle: 'short' }, language === 'pl' ? 'pl-PL' : 'en-US') : ''],
            [t('ordersV2.coordinatorOverview.execution.doneAt'), timeline.executionSnapshot.executionDoneAt ? formatDate(timeline.executionSnapshot.executionDoneAt, { dateStyle: 'short', timeStyle: 'short' }, language === 'pl' ? 'pl-PL' : 'en-US') : ''],
            [t('ordersV2.coordinatorFlow.workDocumentation.generatedPdf'), t(coordinatorGeneratedWorkDocumentationPdfStatusKey(timeline))],
            [t('ordersV2.coordinatorFlow.workDocumentation.approval'), t(workDocumentationApprovalStatusKey(timeline))],
            [t('ordersV2.coordinatorFlow.workDocumentation.sealedPdf'), t(coordinatorSealedWorkDocumentationPdfStatusKey(timeline))],
          ]} />
        </ReadonlySection>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <ReadonlySection title={t('ordersV2.coordinatorOverview.invoice.title')} testId="coordinator-overview-invoice">
          <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={[
            [t('ordersV2.coordinatorFlow.invoice.modernizationProtocolStatus'), t(coordinatorModernizationProtocolStatusKey(modernizationProtocolState))],
            [t('ordersV2.coordinatorFlow.invoice.invoiceIssued'), timeline.invoiceSnapshot.invoiceIssued ? t('common.yes') : t('common.no')],
            [t('ordersV2.coordinatorFlow.completed.payment'), timeline.invoiceSnapshot.paymentCompleted ? t('common.yes') : t('common.no')],
          ]} />
        </ReadonlySection>

        <ReadonlySection title={t('ordersV2.coordinatorOverview.history.title')} testId="coordinator-overview-history">
          <DataRows missingValue={t('ordersV2.coordinatorFlow.values.missing')} rows={timeline.steps.map((step) => [
            t(coordinatorStepTitleKey(step.stepId)),
            t(`ordersV2.coordinatorFlow.stepStatus.${step.status}`),
          ])} />
        </ReadonlySection>
      </section>
    </main>
  )
}

function ReadonlySection({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <Card className="rounded-surface border border-border bg-surface p-4 shadow-sm" data-testid={testId}>
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {children}
      </div>
    </Card>
  )
}

function DataRows({ rows, missingValue }: { rows: Array<[string, string]>; missingValue: string }) {
  return (
    <dl className="grid gap-3">
      {rows.map(([label, value], index) => (
        <div key={`${label}-${index}`} className="grid gap-1 border-b border-border pb-2 last:border-b-0 last:pb-0">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="text-sm text-ink">{value || missingValue}</dd>
        </div>
      ))}
    </dl>
  )
}

function CoordinatorWarehouseObjects({
  emptyText,
  objects,
  shouldShowEmpty,
  title,
}: {
  emptyText: string
  objects: CoordinatorWarehouseObject[]
  shouldShowEmpty: boolean
  title: string
}) {
  const sortedObjects = [...objects].sort((a, b) => a.sequence - b.sequence)

  if (sortedObjects.length === 0 && !shouldShowEmpty) {
    return null
  }

  return (
    <section className="grid gap-2" data-testid="coordinator-overview-warehouse-objects">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {sortedObjects.length > 0 ? (
        <ul className="grid gap-2">
          {sortedObjects.map((item) => (
            <li key={item.objectId} className="rounded-control border border-border bg-surface2 px-3 py-2">
              <p className="text-sm font-medium text-ink">{item.name}</p>
              <p className="mt-1 text-xs text-muted">{item.status}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-control border border-border bg-surface2 px-3 py-2 text-sm text-muted">{emptyText}</p>
      )}
    </section>
  )
}

function DataTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-surface border border-border bg-surface2 px-3 py-2">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-ink">{value}</dd>
    </div>
  )
}

function OverviewMessage({ title }: { title: string }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Card className="rounded-surface border border-border bg-surface p-5">
        <p className="text-sm text-ink">{title}</p>
      </Card>
    </main>
  )
}

function resolveErrorKey(error: unknown): string {
  if (error instanceof ApiError && error.code) {
    return `ordersV2.coordinatorFlow.errors.${error.code}`
  }
  return 'ordersV2.coordinatorFlow.errors.generic'
}
