import { Badge, Button, Card } from '@remodul/ui-web'
import { FileDown, FileSignature, FileText, Images, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import {
  MODERNIZATION_PROTOCOL_PDF_INPUT_ACCEPT,
  validateModernizationProtocolFiles,
  type ModernizationProtocolValidationError,
} from './partnerModernizationProtocolUpload'
import { buildPartnerModernizationProtocolPdfUrl } from './partnerTasksApi'
import type { PartnerModernizationProtocol, PartnerModernizationProtocolState } from './partnerTaskTypes'

type PartnerModernizationProtocolSectionProps = {
  orderId: string
  protocol: PartnerModernizationProtocol
  isOffline: boolean
  onUpload: (orderId: string, files: File | File[]) => Promise<void>
}

type UploadError = ModernizationProtocolValidationError | 'uploadFailed' | null

function buildProtocolPhotosPath(orderId: string, currentSearch: string): string {
  return `/tasks/${orderId}/modernization-protocol/photos${currentSearch}`
}

export function PartnerModernizationProtocolSection({
  orderId,
  protocol,
  isOffline,
  onUpload,
}: PartnerModernizationProtocolSectionProps) {
  const { t, tx } = useI18n()
  const location = useLocation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<UploadError>(null)

  function handleSelectPdf() {
    setError(null)
    inputRef.current?.click()
  }

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''

    const validation = validateModernizationProtocolFiles(files)
    if (!validation.ok) {
      setError(validation.error)
      return
    }

    if (validation.kind !== 'pdf') {
      setError('unsupported')
      return
    }

    setIsUploading(true)
    setError(null)
    try {
      await onUpload(orderId, validation.files)
    } catch {
      setError('uploadFailed')
    } finally {
      setIsUploading(false)
    }
  }

  const submittedPackageLabel = protocol.signedPackageKind === 'photos'
    ? tx('partnerTasks.detail.modernizationProtocol.submittedPhotos', { count: String(protocol.signedFilesCount ?? 0) })
    : (protocol.signedFileName ?? t('partnerTasks.detail.modernizationProtocol.submittedPdf'))

  return (
    <Card
      testId="pwa-partner-modernization-protocol-section"
      className="space-y-4 border-accent/40 bg-accent/5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            <FileSignature className="h-4 w-4" aria-hidden="true" />
            <span>{t('partnerTasks.detail.modernizationProtocol.eyebrow')}</span>
          </div>
          <h2 className="text-lg font-semibold text-ink">
            {t('partnerTasks.detail.modernizationProtocol.title')}
          </h2>
          <p className="text-sm text-muted">{t(bodyKey(protocol.state))}</p>
        </div>
        <Badge testId="pwa-partner-modernization-protocol-status">
          {t(statusLabelKey(protocol.state))}
        </Badge>
      </div>

      {error ? (
        <p
          data-testid="pwa-partner-modernization-protocol-error"
          className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
        >
          {t(errorMessageKey(error))}
        </p>
      ) : null}

      {protocol.state === 'revision-requested' && protocol.coordinatorComment ? (
        <div
          data-testid="pwa-partner-modernization-protocol-revision-note"
          className="rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-ink"
        >
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-warning">
            {t('partnerTasks.detail.modernizationProtocol.revisionNoteLabel')}
          </div>
          <p className="mt-1 whitespace-pre-line">{protocol.coordinatorComment}</p>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept={MODERNIZATION_PROTOCOL_PDF_INPUT_ACCEPT}
        className="hidden"
        data-testid="pwa-partner-modernization-protocol-file-input"
        onChange={handleChange}
      />

      {protocol.canDownloadGenerated ? (
        <div
          data-testid="pwa-partner-modernization-protocol-download-block"
          className="rounded-control border border-border bg-surface p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <FileText className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                {t('partnerTasks.detail.modernizationProtocol.downloadTitle')}
              </p>
              <p className="text-xs text-muted">{t('partnerTasks.detail.modernizationProtocol.downloadHint')}</p>
            </div>
            <a
              href={buildPartnerModernizationProtocolPdfUrl(orderId)}
              target="_blank"
              rel="noreferrer"
              data-testid="pwa-partner-modernization-protocol-download"
              className="ui-focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-2 px-4 text-sm font-semibold text-ink transition hover:bg-panel"
            >
              <FileDown className="h-4 w-4" aria-hidden="true" />
              {t('partnerTasks.detail.modernizationProtocol.download')}
            </a>
          </div>
        </div>
      ) : null}

      {protocol.canUploadSigned ? (
        <div
          data-testid="pwa-partner-modernization-protocol-upload-block"
          className="space-y-3 rounded-control border border-accent/40 bg-surface p-3"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">{t('partnerTasks.detail.modernizationProtocol.signTitle')}</p>
            <p className="text-xs text-muted">{t('partnerTasks.detail.modernizationProtocol.signHint')}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              type="button"
              testId="pwa-partner-modernization-protocol-upload"
              leftIcon={<Upload className="h-4 w-4" />}
              disabled={isOffline}
              loading={isUploading}
              onClick={handleSelectPdf}
            >
              {t(protocol.state === 'revision-requested'
                ? 'partnerTasks.detail.modernizationProtocol.uploadRevision'
                : 'partnerTasks.detail.modernizationProtocol.uploadPdf')}
            </Button>
            <Link
              data-testid="pwa-partner-modernization-protocol-photos-mode"
              className="ui-focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-2 px-4 py-2 text-center text-sm font-semibold text-ink transition hover:bg-panel"
              to={buildProtocolPhotosPath(orderId, location.search)}
            >
              <Images className="h-4 w-4" aria-hidden="true" />
              {t('partnerTasks.detail.modernizationProtocol.uploadPhotos')}
            </Link>
          </div>
        </div>
      ) : null}

      {protocol.state === 'signed-pending-review' ? (
        <div className="rounded-control border border-border bg-surface-2 p-3 text-sm text-ink">
          <p className="font-medium">{submittedPackageLabel}</p>
          <p className="text-xs text-muted">
            {t('partnerTasks.detail.modernizationProtocol.awaitingCoordinatorReview')}
          </p>
        </div>
      ) : null}
    </Card>
  )
}

function statusLabelKey(state: PartnerModernizationProtocolState): MessageKey {
  switch (state) {
    case 'not-generated':
      return 'partnerTasks.detail.modernizationProtocol.status.notGenerated'
    case 'awaiting-signature':
      return 'partnerTasks.detail.modernizationProtocol.status.awaitingSignature'
    case 'signed-pending-review':
      return 'partnerTasks.detail.modernizationProtocol.status.signedPendingReview'
    case 'revision-requested':
      return 'partnerTasks.detail.modernizationProtocol.status.revisionRequested'
    case 'approved':
      return 'partnerTasks.detail.modernizationProtocol.status.approved'
  }
}

function bodyKey(state: PartnerModernizationProtocolState): MessageKey {
  switch (state) {
    case 'not-generated':
      return 'partnerTasks.detail.modernizationProtocol.body.notGenerated'
    case 'awaiting-signature':
      return 'partnerTasks.detail.modernizationProtocol.body.awaitingSignature'
    case 'signed-pending-review':
      return 'partnerTasks.detail.modernizationProtocol.body.signedPendingReview'
    case 'revision-requested':
      return 'partnerTasks.detail.modernizationProtocol.body.revisionRequested'
    case 'approved':
      return 'partnerTasks.detail.modernizationProtocol.body.approved'
  }
}

function errorMessageKey(error: NonNullable<UploadError>): MessageKey {
  return `partnerTasks.detail.modernizationProtocol.errors.${error}`
}
