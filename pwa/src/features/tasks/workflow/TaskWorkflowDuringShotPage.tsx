import { Button, Callout } from '@remodul/ui-web'
import { Camera, Check, ImagePlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../../app/shell/PwaBackGuardContext'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import {
  buildDuringWorkflowObjectPath,
  buildDuringWorkflowObjectShotPath,
  buildDuringWorkflowOverviewPath,
} from './duringPaths'
import { REQUIRED_SHOTS } from './duringWorkflowModel'
import {
  WorkflowPhotoCaptureStage,
  WorkflowPhotoReviewStage,
} from './WorkflowPhotoStage'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import { buildRequiredShotCameraPrompt } from './workflowCameraPrompt'
import {
  type WorkflowPhotoAutoOpenRouteState,
  useWorkflowPhotoAutoOpenRequest,
  withWorkflowPhotoAutoOpen,
} from './workflowPhotoAutoOpen'
import type { DuringObjectDetailShotVm, DuringShotKey } from './duringWorkflowTypes'
import { isDuringWorkflowOpen, useDuringWorkflow } from './useDuringWorkflow'

type DuringShotFlowMode = 'guided' | 'manual'
type DuringShotStage = 'capture' | 'preview' | 'review'

function isDuringShotKey(value: string | undefined): value is DuringShotKey {
  return value === 'front' || value === 'right' || value === 'left' || value === 'back'
}

function buildShotTitle(prefix: string, label: string) {
  return `${prefix} ${label} obiektu`
}

function getProgressLabel(shotKey: DuringShotKey) {
  const index = REQUIRED_SHOTS.findIndex((shot) => shot.key === shotKey)
  return `${index + 1}/${REQUIRED_SHOTS.length}`
}

function getNextGuidedShotKey(shots: DuringObjectDetailShotVm[], currentShotKey: DuringShotKey): DuringShotKey | null {
  const currentIndex = REQUIRED_SHOTS.findIndex((shot) => shot.key === currentShotKey)
  if (currentIndex === -1) {
    return null
  }

  for (const shot of REQUIRED_SHOTS.slice(currentIndex + 1)) {
    const candidate = shots.find((item) => item.key === shot.key)
    if (candidate && !candidate.done) {
      return candidate.key
    }
  }

  return null
}

export function TaskWorkflowDuringShotPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId, objectId, shotKey } = useParams()
  const { t } = useI18n()
  const {
    workflow,
    guardState,
    objectDetail,
    refreshWorkflow,
    saveObjectShot,
  } = useDuringWorkflow(orderId)
  const [stage, setStage] = useState<DuringShotStage>('capture')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const currentOrderId = orderId ?? ''
  const currentObjectId = objectId ?? ''
  const currentShotKey = isDuringShotKey(shotKey) ? shotKey : null
  const routeState = location.state as (WorkflowPhotoAutoOpenRouteState & {
    flowMode?: DuringShotFlowMode
    initialStage?: 'capture' | 'preview'
  }) | null
  const routeInitialStage = routeState?.initialStage
  const detail = objectId ? objectDetail(objectId) : null
  const shot = currentShotKey ? (detail?.requiredShots.find((item) => item.key === currentShotKey) ?? null) : null
  const flowMode = routeState?.flowMode ?? (shot?.interactionKind === 'next' ? 'guided' : 'manual')
  const activeShotRouteKey = `${currentOrderId}:${currentObjectId}:${currentShotKey ?? ''}`
  const {
    autoOpenCamera,
    autoOpenRequestKey,
    consumeWorkflowPhotoAutoOpen,
  } = useWorkflowPhotoAutoOpenRequest({
    location,
    navigate,
    targetKey: currentObjectId && currentShotKey ? `during-shot:${currentObjectId}:${currentShotKey}` : null,
    enabled: stage === 'capture' && !!shot && !shot.done && !selectedFile,
  })

  useEffect(() => {
    if (selectedPreviewUrl) {
      URL.revokeObjectURL(selectedPreviewUrl)
    }

    setSelectedFile(null)
    setSelectedPreviewUrl('')
    setSaveError(null)

    if (!shot) {
      return
    }

    const nextStage = routeInitialStage
      ?? (shot.done ? 'preview' : 'capture')

    setStage(nextStage === 'preview' && shot.done ? 'preview' : 'capture')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- route identity and shot state define the active screen state; route-state cleanup must not reset a picked file.
  }, [activeShotRouteKey, routeInitialStage, shot?.done, shot?.key])

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl)
      }
    }
  }, [selectedPreviewUrl])

  usePwaBackGuard({
    enabled: Boolean(selectedFile),
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: () => {
      if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl)
      }
      setSelectedFile(null)
      setSelectedPreviewUrl('')
      setStage('capture')
    },
  })

  if (!orderId || !objectId || !currentShotKey) {
    return <Navigate to="/tasks" replace />
  }

  function navigateToObject(options: { replace?: boolean } = {}) {
    navigate(buildDuringWorkflowObjectPath(currentOrderId, currentObjectId), {
      replace: options.replace ?? false,
    })
  }

  if (guardState !== 'ready') {
    return (
      <PwaPhotoStepLayout testId="pwa-during-shot-page" contentMaxWidth="xl">
        <StartWorkGuardBlocker guardState={guardState} onRetry={() => void refreshWorkflow()} />
      </PwaPhotoStepLayout>
    )
  }

  if (!isDuringWorkflowOpen(workflow)) {
    return <Navigate to={`/tasks/${currentOrderId}`} replace />
  }

  if (!detail) {
    return <Navigate to={buildDuringWorkflowOverviewPath(currentOrderId)} replace />
  }

  if (!shot) {
    return <Navigate to={buildDuringWorkflowObjectPath(currentOrderId, currentObjectId)} replace />
  }

  if (shot.interactionKind === 'locked') {
    return <Navigate to={buildDuringWorkflowObjectPath(currentOrderId, currentObjectId)} replace />
  }
  const resolvedShotKey = currentShotKey

  const progressLabel = getProgressLabel(resolvedShotKey)
  const nextGuidedShotKey = getNextGuidedShotKey(detail.requiredShots, resolvedShotKey)
  const cameraPrompt = buildRequiredShotCameraPrompt(resolvedShotKey, shot.label, detail.name)

  function handleSelectedFile(file: File) {
    if (selectedPreviewUrl) {
      URL.revokeObjectURL(selectedPreviewUrl)
    }

    setSelectedFile(file)
    setSelectedPreviewUrl(URL.createObjectURL(file))
    setStage('review')
  }

  async function handleConfirm() {
    if (!selectedFile) {
      return
    }

    setIsSaving(true)
    try {
      await saveObjectShot(currentObjectId, resolvedShotKey, selectedFile)
      setSaveError(null)

      if (flowMode === 'guided' && nextGuidedShotKey) {
        navigate(
          buildDuringWorkflowObjectShotPath(currentOrderId, currentObjectId, nextGuidedShotKey),
          {
            state: withWorkflowPhotoAutoOpen({
              flowMode: 'guided' satisfies DuringShotFlowMode,
              initialStage: 'capture' satisfies 'capture' | 'preview',
            }),
          },
        )
        return
      }

      navigateToObject()
    } catch {
      setSaveError(t('workflow.during.shot.saveError'))
    } finally {
      setIsSaving(false)
    }
  }

  if (stage === 'capture') {
    return (
      <PwaPhotoStepLayout testId="pwa-during-shot-page" tone="camera" contentMaxWidth="xl">
        <WorkflowPhotoCaptureStage
          badge={<Camera className="h-8 w-8 text-white" />}
          title={buildShotTitle(t('workflow.during.shot.captureTitlePrefix'), shot.label)}
          body={`${t('workflow.during.shot.progressLabel')} ${progressLabel}. ${t('workflow.during.shot.captureBody')}`}
          triggerLabel={t('workflow.during.shot.openCamera')}
          onFileSelected={handleSelectedFile}
          testId="pwa-during-shot-capture-card"
          triggerTestId="pwa-during-shot-capture-trigger"
          fileInputTestId="pwa-during-shot-file-input"
          cameraPrompt={cameraPrompt}
          autoOpenCamera={autoOpenCamera}
          autoOpenRequestKey={autoOpenRequestKey}
          onAutoOpenConsumed={consumeWorkflowPhotoAutoOpen}
          onAutoOpenCancelled={() => navigateToObject({ replace: true })}
        />
      </PwaPhotoStepLayout>
    )
  }

  if (stage === 'preview') {
    return (
      <PwaPhotoStepLayout testId="pwa-during-shot-page" contentMaxWidth="xl">
        <WorkflowPhotoReviewStage
          testId="pwa-during-shot-preview-page"
          badge={(
            <>
              <ImagePlus className="h-4 w-4" />
              {progressLabel}
            </>
          )}
          title={buildShotTitle(t('workflow.during.shot.previewTitlePrefix'), shot.label)}
          body={`${t('workflow.during.shot.progressLabel')} ${progressLabel}. ${t('workflow.during.shot.previewBody')}`}
          previewSrc={shot.previewUrl ?? ''}
          previewAlt={shot.label}
          previewFallback={<Camera className="h-10 w-10 text-muted" />}
          primaryAction={(
            <WorkflowPhotoCaptureButton
              testId="pwa-during-shot-replace"
              fileInputTestId="pwa-during-shot-file-input"
              onFileSelected={handleSelectedFile}
              cameraPrompt={cameraPrompt}
              leftIcon={<Camera className="h-4 w-4" />}
            >
              {t('workflow.during.shot.replace')}
            </WorkflowPhotoCaptureButton>
          )}
          secondaryAction={(
            <Button
              testId="pwa-during-shot-back-to-object"
              variant="secondary"
              onClick={() => navigateToObject()}
            >
              {t('workflow.during.shot.backToObject')}
            </Button>
          )}
        />
      </PwaPhotoStepLayout>
    )
  }

  return (
    <PwaPhotoStepLayout
      testId="pwa-during-shot-page"
      contentMaxWidth="xl"
      cancelAction={(
        <Button
          variant="secondary"
          leftIcon={<X className="h-4 w-4" />}
          onClick={() => {
            if (selectedPreviewUrl) {
              URL.revokeObjectURL(selectedPreviewUrl)
            }
            setSelectedFile(null)
            setSelectedPreviewUrl('')
            setStage('capture')
          }}
        >
          {t('workflow.camera.cancelPhoto')}
        </Button>
      )}
    >
      <WorkflowPhotoReviewStage
        testId="pwa-during-shot-review-page"
        badge={(
          <>
            <ImagePlus className="h-4 w-4" />
            {progressLabel}
          </>
        )}
        title={buildShotTitle(t('workflow.during.shot.reviewTitlePrefix'), shot.label)}
        body={`${t('workflow.during.shot.progressLabel')} ${progressLabel}. ${t('workflow.during.shot.reviewBody')}`}
        previewSrc={selectedPreviewUrl}
        previewAlt={shot.label}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        primaryAction={(
          <Button
            testId="pwa-during-shot-confirm"
            leftIcon={<Check className="h-4 w-4" />}
            loading={isSaving}
            onClick={() => void handleConfirm()}
          >
            {flowMode === 'guided' && nextGuidedShotKey
              ? t('workflow.during.shot.confirmAndContinue')
              : flowMode === 'manual'
                ? t('workflow.during.shot.confirmAndReturnToObject')
              : t('workflow.during.shot.confirm')}
          </Button>
        )}
        secondaryAction={(
          <WorkflowPhotoCaptureButton
            testId="pwa-during-shot-retake"
            variant="secondary"
            fileInputTestId="pwa-during-shot-file-input"
            onFileSelected={handleSelectedFile}
            cameraPrompt={cameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {t('workflow.during.shot.retake')}
          </WorkflowPhotoCaptureButton>
        )}
      >
        {saveError ? (
          <Callout tone="danger" role="alert">
            {saveError}
          </Callout>
        ) : null}
      </WorkflowPhotoReviewStage>
    </PwaPhotoStepLayout>
  )
}
