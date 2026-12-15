import { ArrowLeft, Eye, FileText } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { formatDate } from '../../../lib/utils'
import { ApiError } from '../../../shared/api/apiClient'
import { Card } from '../../../shared/ui/Card'
import { CoordinatorActionBanner } from './CoordinatorActionBanner'
import { CoordinatorStepper } from './CoordinatorStepper'
import {
  cancelOrderV2WarehousemanTask,
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  type OrdersV2CoordinatorFlowStepId,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2CoordinatorTimelineStepStatus,
  type OrdersV2State,
} from '../ordersV2Api'
import {
  CrewAssignmentStep,
  EstimateStep,
  ExceptionDecisionStep,
  ExecutionHandoffStep,
  InvoiceStep,
  PaymentCloseStep,
  WorkDocumentationReviewStep,
  WaitingForSpecialistDataStep,
  WarehouseObjectsStep,
} from './CoordinatorFlowSteps'
import { buildCoordinatorFlowViewModel } from './coordinatorFlowModel'
import {
  coordinatorOperationalStatusKey,
} from './coordinatorFlowDisplay'
import {
  coordinatorStepTitleKey,
} from './coordinatorFlowText'
import {
  coordinatorFlowSectionId,
  coordinatorOrderSubpageHref,
  coordinatorReturnHref,
  resolveCoordinatorReturnTo,
} from './coordinatorFlowAnchors'
import { CoordinatorCompletedScreen } from './CoordinatorCompletedScreen'
import { useCoordinatorOrderRealtime } from './useCoordinatorOrderRealtime'

export function CoordinatorOrderFlowPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const location = useLocation()
  const { t, language } = useI18n()
  const [timeline, setTimeline] = useState<OrdersV2CoordinatorTimeline | null>(null)
  const [details, setDetails] = useState<OrdersV2State | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [isCancellingWarehousemanTask, setIsCancellingWarehousemanTask] = useState(false)
  const [warehousemanTaskErrorKey, setWarehousemanTaskErrorKey] = useState<string | null>(null)
  const activePanelRef = useRef<HTMLDivElement | null>(null)

  const reload = useCallback(async () => {
    if (!orderId) return
    setErrorKey(null)
    const [nextTimeline, nextDetails] = await Promise.all([
      getOrderV2CoordinatorTimeline(orderId),
      getOrderV2(orderId),
    ])
    setTimeline(nextTimeline)
    setDetails(nextDetails)
  }, [orderId])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setIsLoading(true)
      try {
        await reload()
      } catch (error) {
        if (!cancelled) setErrorKey(resolveErrorKey(error))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [reload])

  useCoordinatorOrderRealtime(orderId, reload, setErrorKey)

  const handleCancelWarehousemanTask = useCallback(async () => {
    if (!orderId) return
    setWarehousemanTaskErrorKey(null)
    setIsCancellingWarehousemanTask(true)
    try {
      await cancelOrderV2WarehousemanTask(orderId)
      await reload()
    } catch (error) {
      setWarehousemanTaskErrorKey(resolveErrorKey(error))
    } finally {
      setIsCancellingWarehousemanTask(false)
    }
  }, [orderId, reload])

  const viewModel = useMemo(
    () => timeline ? buildCoordinatorFlowViewModel(timeline) : null,
    [timeline],
  )
  const returnTo = resolveCoordinatorReturnTo(location.search)

  if (!orderId) {
    return <PageMessage title={t('ordersV2.coordinatorFlow.errors.missingOrderId')} />
  }

  if (isLoading) {
    return <PageMessage title={t('ordersV2.coordinatorFlow.loading')} />
  }

  if (errorKey || !timeline || !details || !viewModel) {
    return <PageMessage title={t(errorKey ?? 'ordersV2.coordinatorFlow.errors.generic')} />
  }

  const returnHref = coordinatorReturnHref(returnTo)
  const overviewHref = coordinatorOrderSubpageHref(orderId, 'overview', returnTo)
  const documentsHref = coordinatorOrderSubpageHref(orderId, 'documents', returnTo)
  const workDocumentationHref = coordinatorOrderSubpageHref(orderId, 'workDocumentation', returnTo)
  const isCompleted = viewModel.activeStepId === 'completed'

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-5 md:px-6" data-testid="coordinator-flow-page">
      {isCompleted ? (
        <CoordinatorCompletedScreen
          details={details}
          timeline={timeline}
          returnHref={returnHref}
          overviewHref={overviewHref}
          documentsHref={documentsHref}
          t={t}
          language={language}
          isCancellingWarehousemanTask={isCancellingWarehousemanTask}
          warehousemanTaskErrorKey={warehousemanTaskErrorKey}
          onCancelWarehousemanTask={handleCancelWarehousemanTask}
        />
      ) : (
        <>
          <header className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-surface border border-border bg-surface px-4 py-4 shadow-sm">
            <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="grid min-w-0 gap-2">
                <Link
                  className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"
                  to={returnHref}
                  data-testid="coordinator-flow-back-to-return"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t('common.backToOrdersList')}
                </Link>
                <div>
                  <p className="text-sm font-medium text-muted">{t('ordersV2.coordinatorFlow.header.kicker')}</p>
                  <h1 className="text-2xl font-semibold text-ink md:text-3xl">{timeline.orderNumber}</h1>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <Link
                  to={overviewHref}
                  data-testid="coordinator-flow-overview-link"
                  className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-surface bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{t('ordersV2.coordinatorFlow.actions.openOverview')}</span>
                </Link>
                <Link
                  to={documentsHref}
                  data-testid="coordinator-flow-documents-link"
                  className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-surface2"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{t('ordersV2.coordinatorFlow.actions.openDocuments')}</span>
                </Link>
              </div>
            </div>
            <div className="grid min-w-0 gap-3 text-sm text-muted sm:grid-cols-3">
              <MetaPill label={t('ordersV2.coordinatorFlow.header.status')} value={t(coordinatorOperationalStatusKey(timeline, viewModel.activeStepId))} />
              <MetaPill label={t('ordersV2.coordinatorFlow.header.location')} value={details.location} />
              <MetaPill label={t('ordersV2.coordinatorFlow.header.executionDate')} value={formatDate(details.executionDate, undefined, language === 'pl' ? 'pl-PL' : 'en-US')} />
            </div>
          </header>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
            <CoordinatorCompactStepper timeline={timeline} activeStepId={viewModel.activeStepId} t={t} />
            <CoordinatorStepper timeline={timeline} activeStepId={viewModel.activeStepId} t={t} />
            <div className="grid min-w-0 gap-3">
              <CoordinatorActionBanner activeStepId={viewModel.activeStepId} panelRef={activePanelRef} t={t} />
              <Card
                ref={activePanelRef}
                id={coordinatorFlowSectionId(viewModel.activeStepId)}
                className="scroll-mt-20 min-w-0 rounded-surface border border-border bg-surface p-5 shadow-sm"
              >
                {renderActiveStep({
                  activeStepId: viewModel.activeStepId,
                  orderId,
                  timeline,
                  overviewHref,
                  workDocumentationHref,
                  t,
                  onTimelineChanged: reload,
                })}
              </Card>
            </div>
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 border-t border-border bg-surface/95 px-4 py-3 shadow-lg backdrop-blur lg:hidden">
            <Link
              to={overviewHref}
              data-testid="coordinator-flow-mobile-overview-link"
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              {t('ordersV2.coordinatorFlow.actions.openOverview')}
            </Link>
          </div>
        </>
      )}
    </main>
  )
}

function renderActiveStep(props: {
  activeStepId: OrdersV2CoordinatorFlowStepId
  orderId: string
  timeline: OrdersV2CoordinatorTimeline
  overviewHref: string
  workDocumentationHref: string
  t: (key: string) => string
  onTimelineChanged: () => Promise<void>
}) {
  switch (props.activeStepId) {
    case 'waitingForSpecialistData':
      return <WaitingForSpecialistDataStep {...props} />
    case 'exceptionDecision':
      return <ExceptionDecisionStep {...props} />
    case 'warehouseObjects':
      return <WarehouseObjectsStep {...props} />
    case 'estimate':
      return <EstimateStep {...props} />
    case 'crewAssignment':
      return <CrewAssignmentStep {...props} />
    case 'executionHandoff':
      return <ExecutionHandoffStep {...props} />
    case 'workDocumentationReview':
      return <WorkDocumentationReviewStep {...props} />
    case 'invoice':
      return <InvoiceStep {...props} />
    case 'paymentClose':
      return <PaymentCloseStep {...props} />
    default:
      return <WaitingForSpecialistDataStep {...props} />
  }
}

function CoordinatorCompactStepper({
  timeline,
  activeStepId,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  activeStepId: OrdersV2CoordinatorFlowStepId
  t: (key: string) => string
}) {
  const viewModel = buildCoordinatorFlowViewModel(timeline)
  const activeIndex = Math.max(0, viewModel.steps.findIndex((step) => step.stepId === activeStepId))
  const activeStep = viewModel.steps[activeIndex] ?? viewModel.steps[0]
  const totalSteps = viewModel.steps.length
  const progress = Math.round(((activeIndex + 1) / totalSteps) * 100)

  return (
    <section
      className="min-w-0 rounded-surface border border-border bg-surface p-4 shadow-sm xl:hidden"
      data-testid="coordinator-flow-compact-stepper"
    >
      <div className="grid min-w-0 gap-3">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase text-muted">
              {t('ordersV2.coordinatorFlow.stepper.step')} {activeIndex + 1} {t('ordersV2.coordinatorFlow.stepper.of')} {totalSteps}
            </p>
            <div data-testid="coordinator-flow-compact-stepper-current" className="mt-1 min-w-0">
              <h2 className="truncate text-lg font-semibold text-ink">{t(coordinatorStepTitleKey(activeStep.stepId))}</h2>
              <p className="text-sm font-medium text-primary">
                {t(`ordersV2.coordinatorFlow.stepStatus.${activeStep.status}`)}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-surface2 px-2.5 py-1 text-xs font-semibold text-muted">
            {progress}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t('ordersV2.coordinatorFlow.stepper.progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          data-testid="coordinator-flow-compact-stepper-progress"
          className="h-2 overflow-hidden rounded-full bg-surface2"
        >
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
        </div>

        <details
          className="group rounded-surface border border-border bg-surface2 px-3 py-2"
          data-testid="coordinator-flow-compact-stepper-details"
        >
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            {t('ordersV2.coordinatorFlow.stepper.allSteps')}
          </summary>
          <ol className="mt-3 grid gap-2">
            {viewModel.steps.map((step, index) => (
              <li
                key={step.stepId}
                className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-surface border px-3 py-2 ${coordinatorCompactStepClasses(step.status, step.stepId === activeStepId)}`}
                data-testid={`coordinator-flow-compact-stepper-${step.stepId}`}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface text-xs font-semibold">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{t(coordinatorStepTitleKey(step.stepId))}</span>
                  <span className="block text-xs">{t(`ordersV2.coordinatorFlow.stepStatus.${step.status}`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </details>
      </div>
    </section>
  )
}

function coordinatorCompactStepClasses(
  status: OrdersV2CoordinatorTimelineStepStatus,
  isActive: boolean,
): string {
  if (isActive) {
    return 'border-primary/30 bg-primary/10 text-primary'
  }

  if (status === 'complete') {
    return 'border-success/30 bg-success/10 text-success'
  }

  if (status === 'blocked') {
    return 'border-error/30 bg-error/10 text-error'
  }

  return 'border-border bg-surface text-muted'
}

function MetaPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-surface border border-border bg-surface2 px-3 py-2">
      <div className="truncate text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 truncate text-sm font-medium text-ink">{value}</div>
    </div>
  )
}

function PageMessage({ title }: { title: string }) {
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
