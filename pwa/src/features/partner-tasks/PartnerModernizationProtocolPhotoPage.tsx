import { Button, Card } from '@remodul/ui-web'
import { Camera, ChevronLeft, ChevronRight, Eye, ImagePlus, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { PwaCameraCapture } from '../../shared/media/PwaCameraCapture'
import type { PwaCameraPrompt } from '../../shared/media/pwaCameraPrompt'
import { PwaPhotoInput } from '../../shared/media/PwaPhotoInput'
import { PwaBottomActionBar, PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'
import {
  formatFileSize,
  isModernizationProtocolPhoto,
  MODERNIZATION_PROTOCOL_MAX_PHOTOS,
  MODERNIZATION_PROTOCOL_PHOTO_INPUT_ACCEPT,
  validateModernizationProtocolFiles,
  type ModernizationProtocolValidationError,
} from './partnerModernizationProtocolUpload'
import { usePartnerTasksRuntime } from './PartnerTasksRuntimeContext'

type PhotoPreview = {
  file: File
  url: string
}

type PhotoUploadError = ModernizationProtocolValidationError | 'uploadFailed'

function validationErrorKey(error: PhotoUploadError | null): MessageKey | null {
  return error ? `partnerTasks.detail.modernizationProtocol.errors.${error}` : null
}

function canAddPhotos(currentCount: number, newFiles: File[]): boolean {
  return currentCount + newFiles.length <= MODERNIZATION_PROTOCOL_MAX_PHOTOS
}

function moveItem(files: File[], fromIndex: number, toIndex: number): File[] {
  const nextFiles = [...files]
  const [item] = nextFiles.splice(fromIndex, 1)
  nextFiles.splice(toIndex, 0, item)
  return nextFiles
}

export function PartnerModernizationProtocolPhotoPage() {
  const { t } = useI18n()
  const { orderId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { detailsByOrderId, syncState, refreshTaskDetails, uploadSignedModernizationProtocol } = usePartnerTasksRuntime()
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<PhotoPreview[]>([])
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const [error, setError] = useState<PhotoUploadError | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null)
  const details = orderId ? detailsByOrderId[orderId] ?? null : null
  const canUpload = details?.modernizationProtocol?.canUploadSigned === true
  const canCapturePhoto = canUpload && files.length < MODERNIZATION_PROTOCOL_MAX_PHOTOS
  const isOffline = syncState === 'offline' || syncState === 'reconnecting'
  const errorKey = validationErrorKey(error)
  const selectedPreview = previewIndex == null ? null : previews[previewIndex] ?? null
  const cameraPrompt: PwaCameraPrompt = {
    primaryLabel: t('partnerTasks.detail.modernizationProtocol.photos.take'),
  }

  useEffect(() => {
    if (orderId && !details) {
      void refreshTaskDetails(orderId)
    }
  }, [details, orderId, refreshTaskDetails])

  useEffect(() => {
    const nextPreviews = files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }))
    setPreviews(nextPreviews)

    return () => {
      for (const preview of nextPreviews) {
        URL.revokeObjectURL(preview.url)
      }
    }
  }, [files])

  function handleSelectedFiles(selectedFiles: File[]) {
    setError(null)

    if (selectedFiles.length === 0) {
      return
    }

    if (selectedFiles.some((file) => !isModernizationProtocolPhoto(file))) {
      setError('unsupported')
      return
    }

    if (!canAddPhotos(files.length, selectedFiles)) {
      setError('tooManyPhotos')
      return
    }

    setFiles([...files, ...selectedFiles])
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    handleSelectedFiles(selectedFiles)
  }

  function handleCameraPhotoSelected(file: File) {
    setCameraOpen(false)
    handleSelectedFiles([file])
  }

  function handleCameraFallbackRequested() {
    cameraFallbackInputRef.current?.click()
  }

  function handleRemove(index: number) {
    setError(null)
    setFiles(files.filter((_, fileIndex) => fileIndex !== index))
  }

  function handleMove(index: number, direction: 'earlier' | 'later') {
    const toIndex = direction === 'earlier' ? index - 1 : index + 1
    if (toIndex < 0 || toIndex >= files.length) {
      return
    }

    setError(null)
    setFiles(moveItem(files, index, toIndex))
  }

  function handleCancelDraft() {
    navigate(orderId ? `/tasks/${orderId}${location.search}` : '/tasks')
  }

  async function handleSubmit() {
    if (!orderId || files.length === 0 || isSubmitting || isOffline || !canUpload) {
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const validation = validateModernizationProtocolFiles(files)
      if (!validation.ok) {
        setError(validation.error)
        return
      }

      await uploadSignedModernizationProtocol(orderId, validation.files)
      navigate(`/tasks/${orderId}${location.search}`)
    } catch {
      setError('uploadFailed')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <PwaScreenScaffold
      testId="pwa-partner-modernization-protocol-photos-page"
      contentMaxWidth="4xl"
      contentClassName="gap-4"
      bottomPadding="action-bar"
    >
      <Card noPadding className="space-y-4 bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              {t('partnerTasks.detail.modernizationProtocol.eyebrow')}
            </p>
            <h1 className="text-2xl font-semibold text-ink">{t('partnerTasks.detail.modernizationProtocol.photos.title')}</h1>
            <p className="text-sm text-muted">{t('partnerTasks.detail.modernizationProtocol.photos.body')}</p>
          </div>
          <p className="rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-semibold text-ink">
            {files.length} {t('partnerTasks.detail.modernizationProtocol.photos.countSuffix')}
          </p>
        </div>

        {details ? (
          <div className="rounded-control border border-border bg-surface-2 p-3">
            <p className="text-sm font-semibold text-ink">{details.orderNumber}</p>
            <p className="text-sm text-muted">{details.location ?? t('partnerTasks.detail.addressMissing')}</p>
          </div>
        ) : null}

        {!canUpload && details ? (
          <p className="rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-ink">
            {t('partnerTasks.detail.modernizationProtocol.body.notGenerated')}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="ui-focus-ring flex min-h-20 cursor-pointer items-center gap-3 rounded-control border border-border bg-surface-2 p-4 transition hover:bg-panel">
            <ImagePlus className="h-5 w-5 text-muted" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">{t('partnerTasks.detail.modernizationProtocol.photos.add')}</span>
            <input
              data-testid="pwa-partner-modernization-protocol-photos-add-input"
              className="sr-only"
              type="file"
              accept={MODERNIZATION_PROTOCOL_PHOTO_INPUT_ACCEPT}
              multiple
              disabled={!canUpload}
              onChange={handleInputChange}
            />
          </label>

          <button
            data-testid="pwa-partner-modernization-protocol-photos-camera-trigger"
            type="button"
            className="ui-focus-ring flex min-h-20 w-full cursor-pointer items-center gap-3 rounded-control border border-border bg-surface-2 p-4 text-left transition hover:bg-panel disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canCapturePhoto}
            onClick={() => setCameraOpen(true)}
          >
            <Camera className="h-5 w-5 text-muted" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">{t('partnerTasks.detail.modernizationProtocol.photos.take')}</span>
          </button>
        </div>
      </Card>

      <PwaPhotoInput
        inputRef={cameraFallbackInputRef}
        testId="pwa-partner-modernization-protocol-photos-camera-fallback-input"
        disabled={!canCapturePhoto}
        onFileSelected={handleCameraPhotoSelected}
      />

      <PwaCameraCapture
        open={cameraOpen}
        cameraPrompt={cameraPrompt}
        onClose={() => setCameraOpen(false)}
        onCaptured={handleCameraPhotoSelected}
        onFallbackRequested={handleCameraFallbackRequested}
        testId="pwa-partner-modernization-protocol-camera-capture"
      />

      {files.length === 0 ? (
        <Card className="flex min-h-48 items-center justify-center bg-surface text-center">
          <p className="text-sm text-muted">{t('partnerTasks.detail.modernizationProtocol.photos.empty')}</p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {previews.map((preview, index) => (
            <Card key={`${preview.file.name}-${preview.file.size}-${index}`} noPadding className="space-y-2 bg-surface p-3">
              <button
                type="button"
                className="ui-focus-ring relative block aspect-[2/1] w-full overflow-hidden rounded-control border border-border bg-surface-2"
                onClick={() => setPreviewIndex(index)}
              >
                <img src={preview.url} alt="" className="h-full w-full object-cover" />
                <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-1 text-xs font-semibold text-white">
                  {t('partnerTasks.detail.modernizationProtocol.photos.pagePrefix')} {index + 1}
                </span>
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{preview.file.name}</p>
                <p className="text-xs text-muted">{formatFileSize(preview.file.size)}</p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-11 w-full"
                  aria-label={t('partnerTasks.detail.modernizationProtocol.photos.moveEarlier')}
                  title={t('partnerTasks.detail.modernizationProtocol.photos.moveEarlier')}
                  disabled={index === 0}
                  onClick={() => handleMove(index, 'earlier')}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-11 w-full"
                  aria-label={t('partnerTasks.detail.modernizationProtocol.photos.moveLater')}
                  title={t('partnerTasks.detail.modernizationProtocol.photos.moveLater')}
                  disabled={index === files.length - 1}
                  onClick={() => handleMove(index, 'later')}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-11 w-full"
                  aria-label={t('partnerTasks.detail.modernizationProtocol.photos.preview')}
                  title={t('partnerTasks.detail.modernizationProtocol.photos.preview')}
                  onClick={() => setPreviewIndex(index)}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-11 w-full"
                  aria-label={t('partnerTasks.detail.modernizationProtocol.photos.remove')}
                  title={t('partnerTasks.detail.modernizationProtocol.photos.remove')}
                  onClick={() => handleRemove(index)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {errorKey ? (
        <p className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {t(errorKey)}
        </p>
      ) : null}

      {isOffline ? (
        <p className="rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-ink">
          {t('partnerTasks.detail.modernizationProtocol.errors.offline')}
        </p>
      ) : null}

      <PwaBottomActionBar
        testId="pwa-partner-modernization-protocol-photos-action-bar"
        contentMaxWidth="4xl"
        contentClassName="sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">
            {files.length} {t('partnerTasks.detail.modernizationProtocol.photos.countSuffix')}
          </p>
          <p className="truncate text-xs text-muted">{details?.orderNumber ?? ''}</p>
        </div>
        <Button type="button" variant="secondary" onClick={handleCancelDraft}>
          {t('partnerTasks.detail.modernizationProtocol.photos.cancelDraft')}
        </Button>
        <Button
          type="button"
          loading={isSubmitting}
          disabled={!canUpload || isOffline || files.length === 0 || isSubmitting}
          leftIcon={<Upload className="h-4 w-4" />}
          onClick={() => void handleSubmit()}
        >
          {isSubmitting
            ? t('partnerTasks.detail.modernizationProtocol.photos.sending')
            : `${t('partnerTasks.detail.modernizationProtocol.photos.send')} ${files.length}`}
        </Button>
      </PwaBottomActionBar>

      {selectedPreview ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4 text-white"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold">
              {t('partnerTasks.detail.modernizationProtocol.photos.pagePrefix')} {(previewIndex ?? 0) + 1}
            </p>
            <Button
              type="button"
              variant="secondary"
              leftIcon={<X className="h-4 w-4" />}
              onClick={() => setPreviewIndex(null)}
            >
              {t('partnerTasks.detail.modernizationProtocol.photos.closePreview')}
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <img src={selectedPreview.url} alt="" className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      ) : null}
    </PwaScreenScaffold>
  )
}
