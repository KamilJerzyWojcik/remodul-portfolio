// Slice 5b — Coordinator Documents Refactor.
//
// This view hosts the current work-documentation PDF controls first,
// then the modernization protocol. Protocol approval is the invoice gate
// since the legacy partner-signing step was removed from the active
// coordinator flow.
import { CheckCircle2, ChevronDown, FileCheck2, FileDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../../shared/ui/Badge'
import { Button } from '../../../shared/ui/Button'
import { Callout } from '../../../shared/ui/Callout'
import type {
  OrdersV2CoordinatorForemanDuringSnapshot,
  OrdersV2CoordinatorForemanEvidenceSnapshot,
  OrdersV2CoordinatorForemanWorkflowSnapshot,
  OrdersV2CoordinatorTimeline,
} from '../ordersV2Api'
import {
  coordinatorForemanCroStatusKey,
  coordinatorForemanDuringStatusKey,
  coordinatorForemanEvidenceStatusKey,
  coordinatorGeneratedWorkDocumentationPdfStatusKey,
  resolveModernizationProtocolGenerateActionState,
  workDocumentationApprovalStatusKey,
  coordinatorSealedWorkDocumentationPdfStatusKey,
  type WorkDocumentationReviewActionState,
} from './coordinatorFlowDisplay'
import type { CoordinatorFlowValidation } from './coordinatorFlowModel'
import { CoordinatorStepIntro } from './CoordinatorStepIntro'
import {
  CoordinatorModernizationProtocolSection,
  type ModernizationProtocolSnapshot,
} from './CoordinatorModernizationProtocolSection'
import type { useModernizationProtocolStep } from './coordinatorFlowHooks'
import {
  CoordinatorCroCompletionCallout,
} from './CoordinatorCroCompletionCallout'
import {
  isCroActionBlockerKey,
  isCoordinatorCroActionRequired,
} from './coordinatorCroCompletionModel'
import {
  DuringDetailsCard,
  EvidenceDetailsCard,
  WorkDocumentationReviewActiveDecisionPanel,
  type ActiveWorkDocumentationDecisionStage,
  type WorkDocumentationReviewStepController,
} from './WorkDocumentationReviewEvidencePanels'

export type { WorkDocumentationReviewStepController } from './WorkDocumentationReviewEvidencePanels'

type Translator = (key: string) => string
type StatusTone = 'success' | 'muted' | 'info' | 'danger' | 'warning'

export function WorkDocumentationReviewStepView({
  timeline,
  workDocumentationHref,
  actionState,
  foremanWorkflow,
  step,
  protocolStep,
  protocolSnapshot,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  workDocumentationHref: string
  actionState: WorkDocumentationReviewActionState
  foremanWorkflow: OrdersV2CoordinatorForemanWorkflowSnapshot
  step: WorkDocumentationReviewStepController
  // Slice 5: optional during rollout; once timeline projects the
  // protocol snapshot, callers will always provide both.
  protocolStep?: ReturnType<typeof useModernizationProtocolStep>
  protocolSnapshot?: ModernizationProtocolSnapshot
  t: Translator
}) {
  const protocolOrderId = timeline.orderId
  const isGenerating = step.pendingAction === 'generate'
  const panelIsBusy = step.isSaving
  const activeDecisionStage = getActiveWorkDocumentationDecisionStage(foremanWorkflow)

  return (
    <div
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5"
      data-testid="coordinator-flow-step-work-documentation-review"
      aria-busy={panelIsBusy ? 'true' : 'false'}
    >
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.workDocumentation.title')}
        description={t('ordersV2.coordinatorFlow.workDocumentation.description')}
      />

      <InfoBanner messageKey={actionState.blockerKey} t={t} />
      <CoordinatorCroCompletionCallout
        during={foremanWorkflow.during}
        href={`${workDocumentationHref}#cro`}
        t={t}
      />
      <ValidationSummary validation={step.validation} t={t} />
      <ActionError errorKey={step.errorKey} t={t} />

      <section
        className="grid gap-3 rounded-surface border border-border bg-surface px-4 py-4"
        data-testid="coordinator-flow-work-documentation-section"
      >
        <header className="grid gap-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>{t('ordersV2.coordinatorFlow.workDocumentation.currentPdf.title')}</span>
          </div>
          <p className="text-sm text-muted">
            {t('ordersV2.coordinatorFlow.workDocumentation.description')}
          </p>
        </header>
        <CurrentPdfCard
          timeline={timeline}
          canDownload={hasCurrentGeneratedWorkDocumentationPdf(timeline)}
          isDownloading={step.pendingAction === 'download'}
          onDownload={() => void step.downloadCurrentPdf()}
          t={t}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <LinkButton to={workDocumentationHref} testId="coordinator-flow-open-work-documentation">
            {t('ordersV2.coordinatorFlow.workDocumentation.open')}
          </LinkButton>
          <Button
            variant="outline"
            testId="coordinator-flow-generate-work-documentation"
            disabled={step.isSaving || !actionState.canGenerateWorkDocumentation}
            loading={isGenerating}
            onClick={() => void step.generateWorkDocumentation()}
          >
            {!isGenerating ? <FileCheck2 className="h-4 w-4" aria-hidden="true" /> : null}
            {t('ordersV2.coordinatorFlow.workDocumentation.generate')}
          </Button>
          <Button
            variant="primary"
            testId="coordinator-flow-approve-work-documentation"
            disabled={step.isSaving || !actionState.canApproveWorkDocumentation}
            loading={step.pendingAction === 'approve'}
            onClick={() => void step.approveWorkDocumentation()}
          >
            {step.pendingAction !== 'approve' ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : null}
            {t('ordersV2.coordinatorFlow.workDocumentation.approve')}
          </Button>
        </div>
        {isCroActionBlockerKey(actionState.blockerKey) ? (
          <p className="text-sm text-muted" data-testid="coordinator-flow-work-documentation-cro-disabled-hint">
            {t('ordersV2.coordinatorFlow.workDocumentation.croCallout.disabledHint')}
          </p>
        ) : null}
      </section>

      {protocolStep && protocolSnapshot ? (
        <CoordinatorModernizationProtocolSection
          orderId={protocolOrderId}
          snapshot={protocolSnapshot}
          step={protocolStep}
          generateActionState={resolveModernizationProtocolGenerateActionState(timeline)}
          t={t}
        />
      ) : null}

      <div className={panelIsBusy ? 'pointer-events-none grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 opacity-70' : 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5'}>
        <WorkDocumentationStatusSteps
          before={foremanWorkflow.before}
          during={foremanWorkflow.during}
          after={foremanWorkflow.after}
          t={t}
        />

        <WorkDocumentationReviewActiveDecisionPanel
          stage={activeDecisionStage}
          before={foremanWorkflow.before}
          after={foremanWorkflow.after}
          step={step}
          t={t}
        />

        <details
          className="group rounded-surface border border-border bg-surface"
          data-testid="coordinator-flow-work-documentation-evidence-details"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink">
            <span>{t('ordersV2.coordinatorFlow.workDocumentation.evidenceDetails.title')}</span>
            <ChevronDown className="h-4 w-4 text-muted transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-3 border-t border-border px-4 py-4 xl:grid-cols-3">
            <EvidenceDetailsCard
              stage="before"
              title={t('ordersV2.coordinatorFlow.workDocumentation.steps.startWork')}
              evidence={foremanWorkflow.before}
              note={step.beforeDecisionNote}
              setNote={step.setBeforeDecisionNote}
              noteErrorKey={step.validation?.fieldErrors.foremanBeforeNote}
              showActions={false}
              approveLabel={t('ordersV2.coordinatorFlow.workDocumentation.foreman.approveBefore')}
              rejectLabel={t('ordersV2.coordinatorFlow.workDocumentation.foreman.rejectBefore')}
              approveTestId="coordinator-flow-foreman-before-approve"
              rejectTestId="coordinator-flow-foreman-before-reject"
              noteTestId="coordinator-flow-foreman-before-note"
              isSaving={step.isSaving}
              onApprove={() => void step.decideBefore('approve')}
              onReject={() => void step.decideBefore('requestRevision')}
              t={t}
            />
            <DuringDetailsCard during={foremanWorkflow.during} t={t} />
            <EvidenceDetailsCard
              stage="after"
              title={t('ordersV2.coordinatorFlow.workDocumentation.steps.afterWork')}
              evidence={foremanWorkflow.after}
              note={step.afterDecisionNote}
              setNote={step.setAfterDecisionNote}
              noteErrorKey={step.validation?.fieldErrors.foremanAfterNote}
              showActions={false}
              approveLabel={t('ordersV2.coordinatorFlow.workDocumentation.foreman.approveAfter')}
              rejectLabel={t('ordersV2.coordinatorFlow.workDocumentation.foreman.rejectAfter')}
              approveTestId="coordinator-flow-foreman-after-approve"
              rejectTestId="coordinator-flow-foreman-after-reject"
              noteTestId="coordinator-flow-foreman-after-note"
              isSaving={step.isSaving}
              onApprove={() => void step.decideAfter('approve')}
              onReject={() => void step.decideAfter('requestRevision')}
              t={t}
            />
          </div>
        </details>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            testId="coordinator-flow-mark-execution-done"
            disabled={step.isSaving || !actionState.canMarkExecutionDone}
            loading={step.pendingAction === 'markDone'}
            onClick={() => void step.markExecutionDone()}
          >
            {t('ordersV2.coordinatorFlow.workDocumentation.markDone')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function getActiveWorkDocumentationDecisionStage(
  foremanWorkflow: OrdersV2CoordinatorForemanWorkflowSnapshot,
): ActiveWorkDocumentationDecisionStage | null {
  if (foremanWorkflow.before.status === 'pending_review') return 'before'
  if (foremanWorkflow.after.status === 'pending_review') return 'after'
  return null
}

function WorkDocumentationStatusSteps({
  before,
  during,
  after,
  t,
}: {
  before: OrdersV2CoordinatorForemanEvidenceSnapshot
  during: OrdersV2CoordinatorForemanDuringSnapshot
  after: OrdersV2CoordinatorForemanEvidenceSnapshot
  t: Translator
}) {
  const steps = [
    {
      testId: 'coordinator-flow-work-documentation-step-start-work',
      title: t('ordersV2.coordinatorFlow.workDocumentation.steps.startWork'),
      status: t(coordinatorForemanEvidenceStatusKey(before.status)),
      signal: t(evidenceSignalKey(before.status)),
      tone: evidenceTone(before.status),
    },
    {
      testId: 'coordinator-flow-work-documentation-step-demolition-cro',
      title: t('ordersV2.coordinatorFlow.workDocumentation.steps.demolitionCro'),
      status: (
        <>
          <span>
            <span className="font-semibold">{t('ordersV2.coordinatorFlow.workDocumentation.foreman.demolition')}:</span>{' '}
            {t(coordinatorForemanDuringStatusKey(during.status))}
          </span>
          <span>
            <span className="font-semibold">{t('ordersV2.coordinatorFlow.workDocumentation.foreman.cro')}:</span>{' '}
            {t(coordinatorForemanCroStatusKey(during.croStatus))}
          </span>
        </>
      ),
      signal: t(duringSignalKey(during)),
      tone: duringTone(during),
    },
    {
      testId: 'coordinator-flow-work-documentation-step-after-work',
      title: t('ordersV2.coordinatorFlow.workDocumentation.steps.afterWork'),
      status: t(coordinatorForemanEvidenceStatusKey(after.status)),
      signal: t(evidenceSignalKey(after.status)),
      tone: evidenceTone(after.status),
    },
  ]

  return (
    <div className="grid gap-3 xl:grid-cols-3" data-testid="coordinator-flow-work-documentation-status-steps">
      {steps.map((item) => (
        <div
          key={item.testId}
          data-testid={item.testId}
          className={`rounded-surface border px-4 py-3 ${statusTileClassName(item.tone)}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 break-words text-base font-semibold">{item.title}</h3>
            <Badge tone={badgeTone(item.tone)}>{item.signal}</Badge>
          </div>
          <div className="mt-2 grid gap-1 text-sm">{item.status}</div>
        </div>
      ))}
    </div>
  )
}

function CurrentPdfCard({
  timeline,
  canDownload,
  isDownloading,
  onDownload,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  canDownload: boolean
  isDownloading: boolean
  onDownload: () => void
  t: Translator
}) {
  return (
    <section
      className="grid gap-3 border-t border-border pt-3 xl:grid-cols-[1fr_auto]"
      data-testid="coordinator-flow-current-pdf-card"
    >
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-ink">{t('ordersV2.coordinatorFlow.workDocumentation.currentPdf.title')}</h3>
          <Badge tone={currentPdfTone(timeline)}>{t(coordinatorGeneratedWorkDocumentationPdfStatusKey(timeline))}</Badge>
        </div>
        <dl className="grid gap-2 text-sm text-muted sm:grid-cols-2">
          <DocumentState label={t('ordersV2.coordinatorFlow.workDocumentation.approval')} value={t(workDocumentationApprovalStatusKey(timeline))} />
          <DocumentState label={t('ordersV2.coordinatorFlow.workDocumentation.sealedPdf')} value={t(coordinatorSealedWorkDocumentationPdfStatusKey(timeline))} />
        </dl>
      </div>
      {canDownload ? (
        <Button
          type="button"
          variant="outline"
          testId="coordinator-flow-download-current-pdf"
          loading={isDownloading}
          disabled={isDownloading}
          onClick={onDownload}
        >
          {!isDownloading ? <FileDown className="h-4 w-4" aria-hidden="true" /> : null}
          {t('ordersV2.coordinatorFlow.workDocumentation.currentPdf.download')}
        </Button>
      ) : null}
    </section>
  )
}

function DocumentState({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide">{label}</dt>
      <dd className="break-words text-ink">{value}</dd>
    </div>
  )
}

function ValidationSummary({ validation, t }: { validation: CoordinatorFlowValidation | null; t: Translator }) {
  if (!validation || Object.keys(validation.fieldErrors).length === 0) return null

  return (
    <div className="rounded-surface border border-danger-border bg-danger-surface px-4 py-3 text-sm text-danger-ink" data-testid="coordinator-flow-validation-summary">
      {t(validation.summaryKey)}
    </div>
  )
}

function ActionError({ errorKey, t }: { errorKey: string | null | undefined; t: Translator }) {
  if (!errorKey) return null

  return (
    <div className="rounded-surface border border-danger-border bg-danger-surface px-4 py-3 text-sm text-danger-ink" data-testid="coordinator-flow-action-error">
      {t(errorKey)}
    </div>
  )
}

function InfoBanner({ messageKey, t }: { messageKey: string | null | undefined; t: Translator }) {
  if (!messageKey) return null

  return (
    <Callout tone="warning" role="none" testId="coordinator-flow-step-blocker" className="max-w-3xl text-sm">
      {t(messageKey)}
    </Callout>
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

function evidenceTone(status: OrdersV2CoordinatorForemanEvidenceSnapshot['status']): StatusTone {
  if (status === 'approved') return 'success'
  if (status === 'revision_requested') return 'danger'
  if (status === 'pending_review' || status === 'in_progress') return 'info'
  return 'muted'
}

function duringTone(during: OrdersV2CoordinatorForemanDuringSnapshot): StatusTone {
  if (isCoordinatorCroActionRequired(during)) return 'warning'
  if (during.status === 'complete' && (during.croStatus === 'pending_measurement' || during.croStatus === 'missing')) return 'info'
  if (during.status === 'complete') return 'success'
  if (during.status === 'in_progress') return 'info'
  return 'muted'
}

function evidenceSignalKey(status: OrdersV2CoordinatorForemanEvidenceSnapshot['status']): string {
  if (status === 'approved') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.passed'
  if (status === 'revision_requested') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.rework'
  if (status === 'blocked') return coordinatorForemanEvidenceStatusKey(status)
  if (status === 'pending_review') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.awaitingDecision'
  if (status === 'in_progress') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.inProgress'
  return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.notStarted'
}

function duringSignalKey(during: OrdersV2CoordinatorForemanDuringSnapshot): string {
  if (isCoordinatorCroActionRequired(during)) return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.actionRequired'
  if (during.status === 'complete' && (during.croStatus === 'pending_measurement' || during.croStatus === 'missing')) {
    return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.awaitingForeman'
  }
  if (during.status === 'complete') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.passed'
  if (during.status === 'in_progress') return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.inProgress'
  return 'ordersV2.coordinatorFlow.workDocumentation.stepSignals.notStarted'
}

function badgeTone(tone: StatusTone): 'success' | 'muted' | 'info' | 'danger' | 'warning' {
  return tone
}

function statusTileClassName(tone: StatusTone): string {
  if (tone === 'success') return 'border-success-border bg-success-surface text-success-ink'
  if (tone === 'danger') return 'border-danger-border bg-danger-surface text-danger-ink'
  if (tone === 'info') return 'border-info-border bg-info-surface text-info-ink'
  if (tone === 'warning') return 'border-warning/40 bg-warning/10 text-ink'
  return 'border-border bg-surface2 text-ink'
}

function currentPdfTone(timeline: OrdersV2CoordinatorTimeline): 'success' | 'warning' | 'muted' {
  const pdf = timeline.executionSnapshot.generatedWorkDocumentationPdf
  if (!pdf) return 'muted'
  if (pdf.isStale || pdf.status === 'stale' || pdf.isDraft || pdf.status === 'draft') return 'warning'
  return 'success'
}

function hasCurrentGeneratedWorkDocumentationPdf(timeline: OrdersV2CoordinatorTimeline): boolean {
  const pdf = timeline.executionSnapshot.generatedWorkDocumentationPdf
  return Boolean(pdf && !pdf.isDraft && !pdf.isStale && pdf.status === 'current')
}
