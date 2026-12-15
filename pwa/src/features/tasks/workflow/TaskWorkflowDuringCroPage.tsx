import { Badge, Button, Callout, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input } from '@remodul/ui-web'
import { Camera, Check, ImagePlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../../app/shell/PwaBackGuardContext'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { buildDuringWorkflowOverviewPath } from './duringPaths'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import { WorkflowPhotoCaptureStage, WorkflowPhotoReviewStage } from './WorkflowPhotoStage'
import { DuringObjectCompletionCard } from './DuringObjectCompletionCard'
import { buildCroCameraPrompt } from './workflowCameraPrompt'
import type { DuringCroPhotoKey } from './duringWorkflowTypes'
import { isDuringWorkflowOpen, useDuringWorkflow } from './useDuringWorkflow'

type ActiveCapture = {
  key: DuringCroPhotoKey
  label: string
  file: File | null
  previewUrl: string
}

const CRO_QUANTITY_DRAFT_PATTERN = /^\d*(?:[.,]\d*)?$/
const CRO_QUANTITY_VALUE_PATTERN = /^\d+(?:[.,]\d+)?$/

function isCroQuantityValue(value: string) {
  return CRO_QUANTITY_VALUE_PATTERN.test(value.trim())
}

function normalizeCroQuantityValue(value: string) {
  return value.trim().replace(',', '.')
}

export function TaskWorkflowDuringCroPage() {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { t } = useI18n()
  const {
    workflow,
    guardState,
    croDetail,
    refreshWorkflow,
    saveCroPhoto,
    setCroQuantity,
    delegateCroToCoordinator,
    resumeCroMeasurement,
  } = useDuringWorkflow(orderId)
  const [activeCapture, setActiveCapture] = useState<ActiveCapture | null>(null)
  const [confirmDelegateOpen, setConfirmDelegateOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDelegatingCro, setIsDelegatingCro] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [quantityError, setQuantityError] = useState<string | null>(null)
  const [quantityDraft, setQuantityDraft] = useState(croDetail.quantityKg)
  const activeCaptureCameraPrompt = activeCapture
    ? buildCroCameraPrompt(activeCapture.key, activeCapture.label)
    : null
  const isCroComplete = croDetail.photos.every((photo) => photo.done) && isCroQuantityValue(croDetail.quantityKg)

  function clearActiveCapture() {
    if (activeCapture?.previewUrl) {
      URL.revokeObjectURL(activeCapture.previewUrl)
    }
    setActiveCapture(null)
  }

  function resetActiveCaptureToCapture() {
    if (activeCapture?.previewUrl) {
      URL.revokeObjectURL(activeCapture.previewUrl)
    }
    setActiveCapture((current) => current
      ? {
          ...current,
          file: null,
          previewUrl: '',
        }
      : current)
  }

  usePwaBackGuard({
    enabled: Boolean(activeCapture?.file),
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: clearActiveCapture,
  })

  useEffect(() => {
    setQuantityDraft(croDetail.quantityKg)
  }, [croDetail.quantityKg])

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (guardState !== 'ready') {
    return (
      <PwaPhotoStepLayout testId="pwa-during-cro-page" contentMaxWidth="xl">
        <StartWorkGuardBlocker guardState={guardState} onRetry={() => void refreshWorkflow()} />
      </PwaPhotoStepLayout>
    )
  }

  if (!isDuringWorkflowOpen(workflow)) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  function handleSelectedFile(file: File) {
    if (!activeCapture) {
      return
    }

    setActiveCapture((current) => {
      if (!current) {
        return current
      }

      if (current.previewUrl) {
        URL.revokeObjectURL(current.previewUrl)
      }

      return {
        ...current,
        file,
        previewUrl: URL.createObjectURL(file),
      }
    })
  }

  async function handleConfirm() {
    if (!activeCapture?.file) {
      return
    }

    setIsSaving(true)
    try {
      setActionError(null)
      await saveCroPhoto(activeCapture.key, activeCapture.file)
      clearActiveCapture()
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelegate() {
    setConfirmDelegateOpen(false)
    setActionError(null)
    setIsDelegatingCro(true)
    try {
      await delegateCroToCoordinator()
    } catch {
      setActionError(t('workflow.during.cro.delegateError'))
    } finally {
      setIsDelegatingCro(false)
    }
  }

  function requestCroDelegation() {
    if (croDetail.hasAnyData) {
      setConfirmDelegateOpen(true)
      return
    }
    void handleDelegate()
  }

  function handleQuantityChange(value: string) {
    if (!CRO_QUANTITY_DRAFT_PATTERN.test(value)) {
      setQuantityError(t('workflow.during.cro.quantityError'))
      return
    }

    setQuantityDraft(value)
    setQuantityError(null)
  }

  async function handleQuantityBlur() {
    if (quantityError) {
      return
    }

    if (!quantityDraft.trim()) {
      setQuantityError(null)
      await setCroQuantity('')
      return
    }

    if (!isCroQuantityValue(quantityDraft)) {
      setQuantityError(t('workflow.during.cro.quantityError'))
      return
    }

    const normalizedQuantity = normalizeCroQuantityValue(quantityDraft)
    setQuantityDraft(normalizedQuantity)
    setQuantityError(null)
    await setCroQuantity(normalizedQuantity)
  }

  if (activeCapture && !activeCapture.file) {
    return (
      <PwaPhotoStepLayout
        testId="pwa-during-cro-page"
        tone="camera"
        contentMaxWidth="xl"
        cancelAction={(
          <Button variant="secondary" leftIcon={<X className="h-4 w-4" />} onClick={clearActiveCapture}>
            {t('workflow.camera.cancelPhoto')}
          </Button>
        )}
      >
        <WorkflowPhotoCaptureStage
          badge={<Camera className="h-8 w-8 text-white" />}
          title={activeCapture.label}
          body={t('workflow.during.cro.captureBody')}
          triggerLabel={t('workflow.during.cro.captureTrigger')}
          onFileSelected={handleSelectedFile}
          testId="pwa-during-cro-capture-card"
          triggerTestId="pwa-during-cro-capture-trigger"
          fileInputTestId="pwa-during-cro-file-input"
          cameraPrompt={activeCaptureCameraPrompt!}
          autoOpenCamera
          autoOpenRequestKey={`during-cro:${activeCapture.key}`}
          onAutoOpenCancelled={() => setActiveCapture(null)}
        />
      </PwaPhotoStepLayout>
    )
  }

  if (activeCapture?.file) {
    return (
      <PwaPhotoStepLayout
        testId="pwa-during-cro-page"
        contentMaxWidth="xl"
        cancelAction={(
          <Button variant="secondary" leftIcon={<X className="h-4 w-4" />} onClick={resetActiveCaptureToCapture}>
            {t('workflow.camera.cancelPhoto')}
          </Button>
        )}
      >
        <WorkflowPhotoReviewStage
          testId="pwa-during-cro-review-page"
          badge={
            <>
              <ImagePlus className="h-4 w-4" />
              {t('workflow.during.cro.preview')}
            </>
          }
          title={activeCapture.label}
          body={t('workflow.during.cro.reviewBody')}
          previewSrc={activeCapture.previewUrl}
          previewAlt={activeCapture.label}
          previewFallback={<Camera className="h-10 w-10 text-muted" />}
          primaryAction={(
            <Button
              testId="pwa-during-cro-confirm"
              leftIcon={<Check className="h-4 w-4" />}
              loading={isSaving}
              onClick={() => void handleConfirm()}
            >
              {t('workflow.during.cro.confirm')}
            </Button>
          )}
          secondaryAction={(
            <WorkflowPhotoCaptureButton
              testId="pwa-during-cro-retake"
              variant="secondary"
              fileInputTestId="pwa-during-cro-file-input"
              onFileSelected={handleSelectedFile}
              cameraPrompt={activeCaptureCameraPrompt!}
              leftIcon={<Camera className="h-4 w-4" />}
            >
              {t('workflow.during.cro.retake')}
            </WorkflowPhotoCaptureButton>
          )}
        />
      </PwaPhotoStepLayout>
    )
  }

  return (
    <PwaPhotoStepLayout testId="pwa-during-cro-page" contentMaxWidth="xl">
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">CRO</h1>
            <Badge tone="brand">CRO</Badge>
          </div>
          <p className="text-sm leading-6 text-muted">
            {t(croDetail.status === 'deferred_to_coordinator'
              ? 'workflow.during.cro.delegatedBody'
              : 'workflow.during.cro.description')}
          </p>
        </Card>

        {actionError ? (
          <Callout tone="danger" role="alert">
            {actionError}
          </Callout>
        ) : null}

        {quantityError && croDetail.status !== 'deferred_to_coordinator' ? (
          <Callout tone="danger" role="alert">
            {quantityError}
          </Callout>
        ) : null}

        {croDetail.status === 'deferred_to_coordinator' ? (
          <div className="space-y-3">
            <DuringObjectCompletionCard
              testId="pwa-during-cro-delegated-complete"
              buttonTestId="pwa-during-cro-back-to-overview"
              progressLabel={t('workflow.during.cro.done')}
              title={t('workflow.during.cro.delegatedTitle')}
              body={t('workflow.during.cro.delegatedBody')}
              cta={t('workflow.during.cro.delegatedCta')}
              onBackToList={() => navigate(buildDuringWorkflowOverviewPath(orderId))}
            />
            <Button
              testId="pwa-during-cro-resume"
              variant="secondary"
              fullWidth
              onClick={() => void resumeCroMeasurement()}
            >
              {t('workflow.during.cro.resume')}
            </Button>
          </div>
        ) : (
          <>
            <section className="space-y-3">
              {croDetail.photos.map((photo) => (
                <button
                  key={photo.key}
                  type="button"
                  onClick={() => setActiveCapture({ key: photo.key, label: photo.label, file: null, previewUrl: '' })}
                  disabled={isDelegatingCro}
                  className="ui-focus-ring flex w-full items-center justify-between rounded-[1.25rem] border border-border bg-surface px-4 py-4 text-left transition hover:border-primary/25"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {photo.previewUrl && !isDelegatingCro ? (
                      <img src={photo.previewUrl} alt={photo.label} className="h-12 w-12 rounded-xl border border-border object-cover" />
                    ) : null}
                    <span className="text-base font-semibold text-ink">{photo.label}</span>
                  </div>
                  <Badge tone={photo.done ? 'success' : 'warning'}>
                    {photo.done ? t('workflow.during.cro.done') : t('workflow.during.cro.takePhoto')}
                  </Badge>
                </button>
              ))}
            </section>

            <Input
              id="during-cro-quantity"
              testId="pwa-during-cro-quantity"
              label={t('workflow.during.cro.quantityLabel')}
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={quantityDraft}
              error={quantityError ?? undefined}
              onChange={(event) => handleQuantityChange(event.target.value)}
              onBlur={() => void handleQuantityBlur()}
            />

            <p className="text-sm text-muted">{t('workflow.during.cro.delegateWarning')}</p>

            {isCroComplete ? (
              <div className="space-y-3">
                <Button
                  testId="pwa-during-cro-back-to-overview"
                  size="lg"
                  fullWidth
                  onClick={() => navigate(buildDuringWorkflowOverviewPath(orderId))}
                >
                  {t('workflow.during.cro.backToOverview')}
                </Button>
                <Button
                  variant="secondary"
                  fullWidth
                  loading={isDelegatingCro}
                  onClick={requestCroDelegation}
                >
                  {t('workflow.during.cro.delegate')}
                </Button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  variant="secondary"
                  loading={isDelegatingCro}
                  onClick={requestCroDelegation}
                >
                  {t('workflow.during.cro.delegate')}
                </Button>
              </div>
            )}
          </>
        )}

        <Dialog open={confirmDelegateOpen} onOpenChange={setConfirmDelegateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('workflow.during.cro.confirmDeleteTitle')}</DialogTitle>
              <DialogDescription>
                {t('workflow.during.cro.confirmDeleteBody')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setConfirmDelegateOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button loading={isDelegatingCro} onClick={() => void handleDelegate()}>
                {t('workflow.during.cro.confirmDelegation')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </PwaPhotoStepLayout>
  )
}
