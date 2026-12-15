import { CheckCircle2, Receipt, Save } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../shared/ui/Button'
import { CheckboxField } from '../../../shared/ui/CheckboxField'
import { Input } from '../../../shared/ui/Input'
import type { OrdersV2CoordinatorTimeline } from '../ordersV2Api'
import { formatOrdersV2ActivityDescription } from '../activityDescription'
import {
  useCrewAssignmentStep,
  useEstimateStep,
  useInvoiceStep,
  useModernizationProtocolStep,
  useWorkDocumentationReviewStep,
  useWarehouseObjectsStep,
} from './coordinatorFlowHooks'
import { getCoordinatorForemanWorkflowSnapshot, resolveWorkDocumentationReviewActionState } from './coordinatorFlowDisplay'
import type { CoordinatorFlowValidation } from './coordinatorFlowModel'
import { decideOrderV2Exception, transitionOrderV2 } from '../ordersV2Api'
import { CrewAssignmentBuilder } from './crew-assignment/CrewAssignmentBuilder'
import { CoordinatorStepIntro } from './CoordinatorStepIntro'
import { WorkDocumentationReviewStepView } from './WorkDocumentationReviewStepView'
import { WarehouseObjectsStepView } from './steps/WarehouseObjectsStepView'

type StepProps = {
  orderId: string
  timeline: OrdersV2CoordinatorTimeline
  overviewHref: string
  workDocumentationHref: string
  t: (key: string) => string
  onTimelineChanged: () => Promise<void>
}

export function WaitingForSpecialistDataStep({ timeline, overviewHref, t }: StepProps) {
  return (
    <StepSurface testId="coordinator-flow-step-waiting">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.waiting.title')}
        description={t('ordersV2.coordinatorFlow.waiting.description')}
      />
      <ReadonlyGrid
        missingValue={t('ordersV2.coordinatorFlow.values.missing')}
        rows={[
          [
            t('ordersV2.coordinatorFlow.labels.activityDescription'),
            formatOrdersV2ActivityDescription(timeline.specialistSnapshot.activityDescription, t),
          ],
          [t('ordersV2.coordinatorFlow.labels.keysLocation'), timeline.specialistSnapshot.keysLocation],
          [t('ordersV2.coordinatorFlow.labels.workGuidelines'), timeline.specialistSnapshot.workGuidelines],
          [t('ordersV2.coordinatorFlow.labels.transportNotes'), timeline.specialistSnapshot.itemsToWarehouse],
          [t('ordersV2.coordinatorFlow.labels.warehouseman'), timeline.specialistSnapshot.warehousemanName],
        ]}
      />
      <LinkButton to={overviewHref} testId="coordinator-flow-waiting-overview">
        {t('ordersV2.coordinatorFlow.actions.openOverview')}
      </LinkButton>
    </StepSurface>
  )
}

export function ExceptionDecisionStep({ orderId, overviewHref, t, onTimelineChanged }: StepProps) {
  const [isSaving, setIsSaving] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  async function decide(decision: 'Approved' | 'Rejected') {
    setIsSaving(true)
    setErrorKey(null)
    try {
      await decideOrderV2Exception(orderId, decision)
      await onTimelineChanged()
    } catch {
      setErrorKey('ordersV2.coordinatorFlow.errors.generic')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <StepSurface testId="coordinator-flow-step-exception">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.exception.title')}
        description={t('ordersV2.coordinatorFlow.exception.description')}
      />
      <ActionError errorKey={errorKey} t={t} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button testId="coordinator-flow-exception-approve" disabled={isSaving} onClick={() => void decide('Approved')}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {t('ordersV2.coordinatorFlow.exception.approve')}
        </Button>
        <Button variant="outline" testId="coordinator-flow-exception-reject" disabled={isSaving} onClick={() => void decide('Rejected')}>
          {t('ordersV2.coordinatorFlow.exception.reject')}
        </Button>
        <LinkButton to={overviewHref} testId="coordinator-flow-exception-overview">
          {t('ordersV2.coordinatorFlow.actions.openOverview')}
        </LinkButton>
      </div>
    </StepSurface>
  )
}

export function WarehouseObjectsStep({ orderId, timeline, t, onTimelineChanged }: StepProps) {
  const step = useWarehouseObjectsStep(orderId, timeline, onTimelineChanged)

  return <WarehouseObjectsStepView timeline={timeline} step={step} t={t} />
}

export function EstimateStep({ orderId, timeline, t, onTimelineChanged }: StepProps) {
  const step = useEstimateStep(orderId, timeline, onTimelineChanged)

  return (
    <StepSurface testId="coordinator-flow-step-estimate">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.estimate.title')}
        description={t('ordersV2.coordinatorFlow.estimate.description')}
      />
      <ValidationSummary validation={step.validation} t={t} />
      <ActionError errorKey={step.errorKey} t={t} />
      <div>
        <Input
          id="coordinator-flow-estimated-amount"
          testId="coordinator-flow-estimated-amount"
          label={t('ordersV2.coordinatorFlow.estimate.amountLabel')}
          inputMode="decimal"
          value={step.estimatedAmount}
          onChange={(event) => step.setEstimatedAmount(event.target.value)}
        />
        <InlineError errorKey={step.validation?.fieldErrors.estimatedAmount} t={t} />
      </div>
      <CheckboxField
        testId="coordinator-flow-collect-gas-for-cro"
        label={t('ordersV2.details.stage2Crew.collectGas.label')}
        checked={step.collectGasForCro}
        disabled={step.isSaving}
        onChange={step.setCollectGasForCro}
      />
      <Button type="button" testId="coordinator-flow-estimate-save" disabled={step.isSaving} onClick={() => void step.save()}>
        <Save className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.actions.saveAndContinue')}
      </Button>
    </StepSurface>
  )
}

export function CrewAssignmentStep({ orderId, timeline, t, onTimelineChanged }: StepProps) {
  const step = useCrewAssignmentStep(orderId, timeline, onTimelineChanged)

  return (
    <StepSurface testId="coordinator-flow-step-crew-assignment">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.crew.title')}
        description={t('ordersV2.coordinatorFlow.crew.description')}
      />
      <ValidationSummary validation={step.validation} t={t} />
      <ActionError errorKey={step.errorKey ?? step.loadErrorKey} t={t} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ModeButton
          active={step.crewMode === 'own'}
          testId="coordinator-flow-crew-mode-own"
          label={t('ordersV2.coordinatorFlow.crew.ownCrew')}
          onClick={() => step.setCrewMode('own')}
        />
        <ModeButton
          active={step.crewMode === 'subcontractor'}
          testId="coordinator-flow-crew-mode-subcontractor"
          label={t('ordersV2.coordinatorFlow.crew.subcontractorCrew')}
          onClick={() => step.setCrewMode('subcontractor')}
        />
      </div>
      {step.crewMode === 'own' ? (
        <div className="grid gap-4">
          <CrewAssignmentBuilder
            workers={step.workers}
            selectedWorkers={step.selectedWorkers}
            foremanWorker={step.foremanWorker}
            foremanWorkerId={step.foremanWorkerId}
            workerIds={step.workerIds}
            isSaving={step.isSaving}
            t={t}
            onToggleWorker={step.toggleWorker}
            onChooseForeman={step.chooseForemanWorker}
          />
          <InlineError errorKey={step.validation?.fieldErrors.foremanWorkerId} t={t} />
          <InlineError errorKey={step.validation?.fieldErrors.workerIds} t={t} />
        </div>
      ) : (
        <div>
          <label className="grid gap-1 text-sm font-medium text-ink" htmlFor="coordinator-flow-subcontractor-select">
            {t('ordersV2.coordinatorFlow.crew.subcontractorLabel')}
            <select
              id="coordinator-flow-subcontractor-select"
              data-testid="coordinator-flow-subcontractor-select"
              className="h-11 rounded-surface border border-border bg-surface px-3 text-sm text-ink"
              value={step.subcontractorId ?? ''}
              onChange={(event) => step.setSubcontractorId(event.target.value || null)}
            >
              <option value="">{t('ordersV2.coordinatorFlow.crew.emptySubcontractor')}</option>
              {step.subcontractors.map((subcontractor) => (
                <option key={subcontractor.subcontractorId} value={subcontractor.subcontractorId}>
                  {subcontractor.firstName} {subcontractor.lastName}
                </option>
              ))}
            </select>
          </label>
          <InlineError errorKey={step.validation?.fieldErrors.subcontractorId} t={t} />
        </div>
      )}
      <Button type="button" testId="coordinator-flow-crew-save" disabled={step.isSaving} onClick={() => void step.save()}>
        <Save className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.actions.saveAndContinue')}
      </Button>
    </StepSurface>
  )
}

export function ExecutionHandoffStep({ orderId, t, onTimelineChanged }: StepProps) {
  const [isSaving, setIsSaving] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  async function startExecution() {
    setIsSaving(true)
    setErrorKey(null)
    try {
      await transitionOrderV2(orderId, 'StartExecution')
      await onTimelineChanged()
    } catch {
      setErrorKey('ordersV2.coordinatorFlow.errors.generic')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <StepSurface testId="coordinator-flow-step-execution-handoff">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.executionHandoff.title')}
        description={t('ordersV2.coordinatorFlow.executionHandoff.description')}
      />
      <ActionError errorKey={errorKey} t={t} />
      <Button testId="coordinator-flow-start-execution" disabled={isSaving} onClick={() => void startExecution()}>
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.executionHandoff.start')}
      </Button>
    </StepSurface>
  )
}

export function WorkDocumentationReviewStep({ orderId, timeline, workDocumentationHref, t, onTimelineChanged }: StepProps) {
  const step = useWorkDocumentationReviewStep(orderId, onTimelineChanged)
  const protocolStep = useModernizationProtocolStep(orderId, onTimelineChanged)
  const actionState = resolveWorkDocumentationReviewActionState(timeline)
  const foremanWorkflow = getCoordinatorForemanWorkflowSnapshot(timeline)
  const snapshot = timeline.executionSnapshot.modernizationProtocol
  const protocolSnapshot = {
    state: snapshot?.state ?? 'not-generated',
    generatedAtIso: snapshot?.generatedAtUtc ?? null,
    submittedAtIso: snapshot?.signedSubmittedAtUtc ?? null,
    approvedAtIso: snapshot?.approvedAtUtc ?? null,
    coordinatorComment: snapshot?.coordinatorComment ?? null,
    revisionRequestedAtIso: snapshot?.revisionRequestedAtUtc ?? null,
  } as const

  return (
    <WorkDocumentationReviewStepView
      timeline={timeline}
      workDocumentationHref={workDocumentationHref}
      actionState={actionState}
      foremanWorkflow={foremanWorkflow}
      step={step}
      protocolStep={protocolStep}
      protocolSnapshot={protocolSnapshot}
      t={t}
    />
  )
}

export function InvoiceStep({ orderId, timeline, t, onTimelineChanged }: StepProps) {
  const step = useInvoiceStep(orderId, onTimelineChanged)

  return (
    <StepSurface testId="coordinator-flow-step-invoice">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.invoice.title')}
        description={t('ordersV2.coordinatorFlow.invoice.description')}
      />
      <ActionError errorKey={step.errorKey} t={t} />
      <ReadonlyGrid
        missingValue={t('ordersV2.coordinatorFlow.values.missing')}
        rows={[
          [
            t('ordersV2.coordinatorFlow.invoice.modernizationProtocolStatus'),
            t(modernizationProtocolStatusKey(timeline.executionSnapshot.modernizationProtocol?.state ?? 'not-generated')),
          ],
          [t('ordersV2.coordinatorFlow.invoice.invoiceIssued'), timeline.invoiceSnapshot.invoiceIssued ? t('common.yes') : t('common.no')],
        ]}
      />
      <Button testId="coordinator-flow-mark-invoice-issued" disabled={step.isSaving} onClick={() => void step.markInvoiceIssued()}>
        <Receipt className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.invoice.markIssued')}
      </Button>
    </StepSurface>
  )
}

function modernizationProtocolStatusKey(state: NonNullable<OrdersV2CoordinatorTimeline['executionSnapshot']['modernizationProtocol']>['state']): string {
  return `ordersV2.coordinatorFlow.modernizationProtocol.status.${{
    'not-generated': 'notGenerated',
    'awaiting-signature': 'awaitingSignature',
    'signed-pending-review': 'signedPendingReview',
    'revision-requested': 'revisionRequested',
    approved: 'approved',
  }[state]}`
}

export function PaymentCloseStep({ orderId, t, onTimelineChanged }: StepProps) {
  const step = useInvoiceStep(orderId, onTimelineChanged)

  return (
    <StepSurface testId="coordinator-flow-step-payment-close">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.payment.title')}
        description={t('ordersV2.coordinatorFlow.payment.description')}
      />
      <ActionError errorKey={step.errorKey} t={t} />
      <Button testId="coordinator-flow-close-order" disabled={step.isSaving} onClick={() => void step.closeOrder()}>
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.payment.close')}
      </Button>
    </StepSurface>
  )
}

function StepSurface({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div className="grid gap-5" data-testid={testId}>
      {children}
    </div>
  )
}

function ValidationSummary({ validation, t }: { validation: CoordinatorFlowValidation | null; t: (key: string) => string }) {
  if (!validation || Object.keys(validation.fieldErrors).length === 0) return null

  return (
    <div className="rounded-surface border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" data-testid="coordinator-flow-validation-summary">
      {t(validation.summaryKey)}
    </div>
  )
}

function ActionError({ errorKey, t }: { errorKey: string | null | undefined; t: (key: string) => string }) {
  if (!errorKey) return null

  return (
    <div className="rounded-surface border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" data-testid="coordinator-flow-action-error">
      {t(errorKey)}
    </div>
  )
}

function InlineError({ errorKey, t }: { errorKey: string | undefined; t: (key: string) => string }) {
  if (!errorKey) return null
  return <p className="mt-1 text-sm text-danger">{t(errorKey)}</p>
}

function ReadonlyGrid({ rows, missingValue }: { rows: Array<[string, string]>; missingValue: string }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-surface border border-border bg-surface2 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-1 text-sm text-ink">{value || missingValue}</dd>
        </div>
      ))}
    </dl>
  )
}

function ModeButton({
  active,
  testId,
  label,
  onClick,
}: {
  active: boolean
  testId: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      className={`rounded-surface border px-4 py-3 text-left text-sm font-medium ${
        active ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface2 text-ink'
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

function LinkButton({ to, testId, children }: { to: string; testId: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className="inline-flex min-h-10 items-center justify-center rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-surface2"
    >
      {children}
    </Link>
  )
}
