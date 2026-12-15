import { CheckCircle2 } from 'lucide-react'
import { formatDate } from '../../../lib/utils'
import { Button } from '../../../shared/ui/Button'
import type {
  OrdersV2CoordinatorForemanDuringSnapshot,
  OrdersV2CoordinatorForemanEvidenceSnapshot,
} from '../ordersV2Api'
import {
  coordinatorForemanCroStatusKey,
  coordinatorForemanDuringStatusKey,
  coordinatorForemanEvidenceStatusKey,
} from './coordinatorFlowDisplay'
import type { CoordinatorFlowValidation } from './coordinatorFlowModel'
import type { WorkDocumentationReviewPendingAction } from './coordinatorFlowHooks'

type Translator = (key: string) => string

export type ActiveWorkDocumentationDecisionStage = 'before' | 'after'

export type WorkDocumentationReviewStepController = {
  beforeDecisionNote: string
  setBeforeDecisionNote: (value: string) => void
  afterDecisionNote: string
  setAfterDecisionNote: (value: string) => void
  decideBefore: (decision: 'approve' | 'requestRevision') => Promise<void>
  decideAfter: (decision: 'approve' | 'requestRevision') => Promise<void>
  generateWorkDocumentation: () => Promise<void>
  downloadCurrentPdf: () => Promise<void>
  approveWorkDocumentation: () => Promise<void>
  markExecutionDone: () => Promise<void>
  validation: CoordinatorFlowValidation | null
  isSaving: boolean
  pendingAction: WorkDocumentationReviewPendingAction | null
  errorKey: string | null
}

export function WorkDocumentationReviewActiveDecisionPanel({
  stage,
  before,
  after,
  step,
  t,
}: {
  stage: ActiveWorkDocumentationDecisionStage | null
  before: OrdersV2CoordinatorForemanEvidenceSnapshot
  after: OrdersV2CoordinatorForemanEvidenceSnapshot
  step: WorkDocumentationReviewStepController
  t: Translator
}) {
  if (!stage) return null

  return (
    <section
      className="grid gap-4 rounded-surface border border-info-border bg-info-surface px-4 py-4 text-info-ink"
      data-testid="coordinator-flow-active-decision-panel"
    >
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">{t('ordersV2.coordinatorFlow.workDocumentation.decision.title')}</h3>
      </div>
      {stage === 'before' ? (
        <EvidenceDetailsCard
          stage="before"
          title={t('ordersV2.coordinatorFlow.workDocumentation.steps.startWork')}
          evidence={before}
          note={step.beforeDecisionNote}
          setNote={step.setBeforeDecisionNote}
          noteErrorKey={step.validation?.fieldErrors.foremanBeforeNote}
          showActions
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
      ) : (
        <EvidenceDetailsCard
          stage="after"
          title={t('ordersV2.coordinatorFlow.workDocumentation.steps.afterWork')}
          evidence={after}
          note={step.afterDecisionNote}
          setNote={step.setAfterDecisionNote}
          noteErrorKey={step.validation?.fieldErrors.foremanAfterNote}
          showActions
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
      )}
    </section>
  )
}

export function EvidenceDetailsCard({
  stage,
  evidence,
  title,
  note,
  setNote,
  noteErrorKey,
  showActions,
  approveLabel,
  rejectLabel,
  approveTestId,
  rejectTestId,
  noteTestId,
  isSaving,
  onApprove,
  onReject,
  t,
}: {
  stage: 'before' | 'after'
  evidence: OrdersV2CoordinatorForemanEvidenceSnapshot
  title: string
  note: string
  setNote: (value: string) => void
  noteErrorKey?: string
  showActions: boolean
  approveLabel: string
  rejectLabel: string
  approveTestId: string
  rejectTestId: string
  noteTestId: string
  isSaving: boolean
  onApprove: () => void
  onReject: () => void
  t: Translator
}) {
  return (
    <section
      className="grid gap-3 rounded-surface border border-border bg-surface px-3 py-3 text-ink"
      data-testid={`coordinator-flow-foreman-${stage}-card`}
    >
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <DetailGrid
        rows={[
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.status'), t(coordinatorForemanEvidenceStatusKey(evidence.status))],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.photos'), String(evidence.photosCount)],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.submittedAt'), formatOptionalDate(evidence.submittedAt, t)],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.decidedAt'), formatOptionalDate(evidence.decidedAt, t)],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.decisionNote'), evidence.decisionNote ?? ''],
        ]}
        missingValue={t('ordersV2.coordinatorFlow.values.missing')}
      />
      {showActions ? (
        <div className="grid gap-2">
          <label className="grid gap-1 text-sm font-medium text-ink" htmlFor={noteTestId}>
            {t('ordersV2.coordinatorFlow.workDocumentation.foreman.correctionNoteLabel')}
            <textarea
              id={noteTestId}
              data-testid={noteTestId}
              className="min-h-20 rounded-surface border border-border bg-surface px-3 py-2 text-sm text-ink"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <InlineError errorKey={noteErrorKey} t={t} />
          <div className="flex flex-col gap-2">
            <Button type="button" testId={approveTestId} disabled={isSaving} onClick={onApprove}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {approveLabel}
            </Button>
            <Button type="button" variant="outline" testId={rejectTestId} disabled={isSaving} onClick={onReject}>
              {rejectLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

export function DuringDetailsCard({ during, t }: { during: OrdersV2CoordinatorForemanDuringSnapshot; t: Translator }) {
  return (
    <section
      className="grid gap-3 rounded-surface border border-border bg-surface px-3 py-3 text-ink"
      data-testid="coordinator-flow-foreman-during-card"
    >
      <h3 className="text-sm font-semibold text-ink">{t('ordersV2.coordinatorFlow.workDocumentation.steps.demolitionCro')}</h3>
      <DetailGrid
        rows={[
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.demolition'), t(coordinatorForemanDuringStatusKey(during.status))],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.objects'), String(during.objectsCount)],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.cro'), t(coordinatorForemanCroStatusKey(during.croStatus))],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.croQuantity'), during.croQuantityKg ?? ''],
          [t('ordersV2.coordinatorFlow.workDocumentation.foreman.completedAt'), formatOptionalDate(during.completedAt, t)],
        ]}
        missingValue={t('ordersV2.coordinatorFlow.values.missing')}
      />
    </section>
  )
}

function DetailGrid({ rows, missingValue }: { rows: Array<[string, string]>; missingValue: string }) {
  return (
    <dl className="grid gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid gap-0.5">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value || missingValue}</dd>
        </div>
      ))}
    </dl>
  )
}

function InlineError({ errorKey, t }: { errorKey: string | undefined; t: Translator }) {
  if (!errorKey) return null
  return <p className="text-xs font-semibold text-danger-ink">{t(errorKey)}</p>
}

function formatOptionalDate(value: string | null | undefined, t: Translator): string {
  return value ? formatDate(value) : t('ordersV2.coordinatorFlow.values.missing')
}
