import { FileDown, FileSignature, Sparkles, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../../../shared/ui/Badge'
import { Button } from '../../../shared/ui/Button'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'
import {
  downloadOrderV2ModernizationProtocolPdf,
  downloadOrderV2SignedModernizationProtocolPackage,
} from '../ordersV2Api'
import type { ModernizationProtocolGenerateActionState } from './coordinatorFlowDisplay'
import type { useModernizationProtocolStep } from './coordinatorFlowHooks'

// Slice 5/3b — Coordinator-side modernization protocol section.
//
// State-driven CTAs:
//   not-generated           -> Wygeneruj protokol
//   awaiting-signature      -> Wygeneruj ponownie + Pobierz oryginalny PDF
//   signed-pending-review   -> Akceptuj + Odeslij z komentarzem + Pobierz oryg/podpisany
//   revision-requested      -> Wygeneruj ponownie (czekamy az partner przesle poprawiona wersje)
//   approved                -> Pobierz oryg/podpisany; regeneration is blocked
//
// The revision modal is intentionally inline — a one-textarea form does
// not justify a Dialog component.

export type ModernizationProtocolSnapshot = {
  readonly state: 'not-generated' | 'awaiting-signature' | 'signed-pending-review' | 'revision-requested' | 'approved'
  readonly generatedAtIso?: string | null
  readonly submittedAtIso?: string | null
  readonly approvedAtIso?: string | null
  readonly coordinatorComment?: string | null
  readonly revisionRequestedAtIso?: string | null
}

type Translator = (key: string) => string
type StepController = ReturnType<typeof useModernizationProtocolStep>

export function CoordinatorModernizationProtocolSection({
  orderId,
  snapshot,
  step,
  generateActionState,
  t,
}: {
  orderId: string
  snapshot: ModernizationProtocolSnapshot
  step: StepController
  generateActionState: ModernizationProtocolGenerateActionState
  t: Translator
}) {
  const generating = step.pendingAction === 'generate'
  const approving = step.pendingAction === 'approve'
  const requestingRevision = step.pendingAction === 'requestRevision'
  const busy = step.isSaving
  const canGenerate = generateActionState.canGenerate

  const [revisionOpen, setRevisionOpen] = useState(false)
  const [revisionComment, setRevisionComment] = useState('')

  const hasGenerated = snapshot.state !== 'not-generated'
  const hasSigned = snapshot.state === 'signed-pending-review'
    || snapshot.state === 'revision-requested'
    || snapshot.state === 'approved'
  const showGenerate = snapshot.state !== 'approved'

  const [downloadingKind, setDownloadingKind] = useState<'generated' | 'signed' | null>(null)

  const downloadGenerated = async () => {
    setDownloadingKind('generated')
    try {
      const { blob, fileName } = await downloadOrderV2ModernizationProtocolPdf(orderId)
      saveBlobAsFile(blob, fileName || 'modernization-protocol.pdf')
    } finally {
      setDownloadingKind(null)
    }
  }

  const downloadSigned = async () => {
    setDownloadingKind('signed')
    try {
      const { blob, fileName } = await downloadOrderV2SignedModernizationProtocolPackage(orderId)
      saveBlobAsFile(blob, fileName || 'signed-modernization-protocol.bin')
    } finally {
      setDownloadingKind(null)
    }
  }

  const submitRevision = async () => {
    await step.requestRevision(revisionComment)
    if (!step.errorKey) {
      setRevisionComment('')
      setRevisionOpen(false)
    }
  }

  return (
    <section
      data-testid="coordinator-flow-modernization-protocol-section"
      className="rounded-surface border border-accent/40 bg-accent/5 p-4"
      aria-busy={busy ? 'true' : 'false'}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            <FileSignature className="h-4 w-4" aria-hidden="true" />
            <span>{t('ordersV2.coordinatorFlow.modernizationProtocol.eyebrow')}</span>
          </div>
          <h3 className="mt-1 text-lg font-semibold text-ink">
            {t('ordersV2.coordinatorFlow.modernizationProtocol.title')}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {t('ordersV2.coordinatorFlow.modernizationProtocol.body')}
          </p>
        </div>
        <StatusBadge state={snapshot.state} t={t} />
      </header>

      {snapshot.state === 'revision-requested' && snapshot.coordinatorComment ? (
        <div
          data-testid="coordinator-flow-modernization-protocol-revision-note"
          className="mt-3 rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-ink"
        >
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-warning">
            {t('ordersV2.coordinatorFlow.modernizationProtocol.revisionNoteLabel')}
          </div>
          <p className="mt-1 whitespace-pre-line">{snapshot.coordinatorComment}</p>
        </div>
      ) : null}

      {step.errorKey ? (
        <p
          data-testid="coordinator-flow-modernization-protocol-error"
          className="mt-3 rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
        >
          {t(step.errorKey)}
        </p>
      ) : null}

      {showGenerate && !canGenerate && shouldShowGenerateBlocker(generateActionState.blockerKey) ? (
        <p
          data-testid="coordinator-flow-modernization-protocol-generate-blocker"
          className="mt-3 rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-ink"
        >
          {t(generateActionState.blockerKey ?? '')}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4">
        {snapshot.state === 'signed-pending-review' ? (
          <div className="grid gap-2" data-testid="coordinator-flow-modernization-protocol-decision-group">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              {t('ordersV2.coordinatorFlow.modernizationProtocol.groups.decision')}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                testId="coordinator-flow-modernization-protocol-approve"
                loading={approving}
                disabled={busy && !approving}
                onClick={() => void step.approveSigned()}
              >
                {t('ordersV2.coordinatorFlow.modernizationProtocol.approve')}
              </Button>
              <Button
                type="button"
                variant="outline"
                testId="coordinator-flow-modernization-protocol-request-revision"
                disabled={busy}
                leftIcon={<Undo2 className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setRevisionOpen((prev) => !prev)}
              >
                {t('ordersV2.coordinatorFlow.modernizationProtocol.requestRevision')}
              </Button>
            </div>
          </div>
        ) : null}

        {hasGenerated || hasSigned ? (
          <div className="grid gap-2" data-testid="coordinator-flow-modernization-protocol-files-group">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              {t('ordersV2.coordinatorFlow.modernizationProtocol.groups.files')}
            </p>
            <div className="flex flex-wrap gap-2">
              {hasGenerated ? (
                <button
                  type="button"
                  onClick={() => void downloadGenerated()}
                  disabled={downloadingKind === 'generated'}
                  data-testid="coordinator-flow-modernization-protocol-download-generated"
                  className="ui-focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-surface2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  {t('ordersV2.coordinatorFlow.modernizationProtocol.downloadGenerated')}
                </button>
              ) : null}

              {hasSigned ? (
                <button
                  type="button"
                  onClick={() => void downloadSigned()}
                  disabled={downloadingKind === 'signed'}
                  data-testid="coordinator-flow-modernization-protocol-download-signed"
                  className="ui-focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-surface2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  {t('ordersV2.coordinatorFlow.modernizationProtocol.downloadSigned')}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {showGenerate && snapshot.state === 'signed-pending-review' ? (
          <details
            className="group rounded-control border border-border bg-surface px-3 py-2"
            data-testid="coordinator-flow-modernization-protocol-regenerate-panel"
          >
            <summary className="cursor-pointer list-none text-sm font-semibold text-muted">
              {t('ordersV2.coordinatorFlow.modernizationProtocol.groups.regenerate')}
            </summary>
            <div className="mt-3 grid gap-2">
              <p className="text-sm text-muted">
                {t('ordersV2.coordinatorFlow.modernizationProtocol.regenerateWarning')}
              </p>
              <Button
                type="button"
                variant="outline"
                testId="coordinator-flow-modernization-protocol-generate"
                loading={generating}
                disabled={!canGenerate || (busy && !generating)}
                leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void step.generate()}
              >
                {t('ordersV2.coordinatorFlow.modernizationProtocol.regenerate')}
              </Button>
            </div>
          </details>
        ) : null}

        {showGenerate && snapshot.state !== 'signed-pending-review' ? (
          <div className="flex flex-wrap gap-2" data-testid="coordinator-flow-modernization-protocol-generate-group">
            <Button
              type="button"
              variant={snapshot.state === 'not-generated' ? 'primary' : 'outline'}
              testId="coordinator-flow-modernization-protocol-generate"
              loading={generating}
              disabled={!canGenerate || (busy && !generating)}
              leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void step.generate()}
            >
              {t(
                snapshot.state === 'not-generated'
                  ? 'ordersV2.coordinatorFlow.modernizationProtocol.generate'
                  : 'ordersV2.coordinatorFlow.modernizationProtocol.regenerate',
              )}
            </Button>
          </div>
        ) : null}
      </div>

      {revisionOpen ? (
        <div
          data-testid="coordinator-flow-modernization-protocol-revision-form"
          className="mt-4 grid gap-2 rounded-control border border-border bg-surface p-3"
        >
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-ink">
              {t('ordersV2.coordinatorFlow.modernizationProtocol.revisionFormLabel')}
            </span>
            <textarea
              data-testid="coordinator-flow-modernization-protocol-revision-textarea"
              value={revisionComment}
              onChange={(e) => setRevisionComment(e.target.value)}
              rows={3}
              maxLength={500}
              className="min-h-20 rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              testId="coordinator-flow-modernization-protocol-revision-submit"
              loading={requestingRevision}
              disabled={busy && !requestingRevision}
              onClick={() => void submitRevision()}
            >
              {t('ordersV2.coordinatorFlow.modernizationProtocol.revisionSubmit')}
            </Button>
            <Button
              type="button"
              variant="outline"
              testId="coordinator-flow-modernization-protocol-revision-cancel"
              disabled={busy}
              onClick={() => {
                setRevisionOpen(false)
                setRevisionComment('')
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function shouldShowGenerateBlocker(blockerKey: string | null): boolean {
  return Boolean(
    blockerKey?.startsWith('ordersV2.coordinatorFlow.modernizationProtocol.blockers.')
    || blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro'
    || blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForCroMeasurement',
  )
}

function StatusBadge({ state, t }: { state: ModernizationProtocolSnapshot['state']; t: Translator }) {
  switch (state) {
    case 'not-generated':
      return (
        <Badge tone="muted" testId="coordinator-flow-modernization-protocol-status">
          {t('ordersV2.coordinatorFlow.modernizationProtocol.status.notGenerated')}
        </Badge>
      )
    case 'awaiting-signature':
      return (
        <Badge tone="info" testId="coordinator-flow-modernization-protocol-status">
          {t('ordersV2.coordinatorFlow.modernizationProtocol.status.awaitingSignature')}
        </Badge>
      )
    case 'signed-pending-review':
      return (
        <Badge tone="warning" testId="coordinator-flow-modernization-protocol-status">
          {t('ordersV2.coordinatorFlow.modernizationProtocol.status.signedPendingReview')}
        </Badge>
      )
    case 'revision-requested':
      return (
        <Badge tone="warning" testId="coordinator-flow-modernization-protocol-status">
          {t('ordersV2.coordinatorFlow.modernizationProtocol.status.revisionRequested')}
        </Badge>
      )
    case 'approved':
      return (
        <Badge tone="success" testId="coordinator-flow-modernization-protocol-status">
          {t('ordersV2.coordinatorFlow.modernizationProtocol.status.approved')}
        </Badge>
      )
  }
}
