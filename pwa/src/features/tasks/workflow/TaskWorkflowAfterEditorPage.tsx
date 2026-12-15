import { Button } from '@remodul/ui-web'
import { Camera, Check, Tags } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../../app/shell/PwaBackGuardContext'
import { PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import { WorkflowPhotoCaptureStage, WorkflowPhotoReviewStage } from './WorkflowPhotoStage'
import { useI18n } from '../../../i18n/I18nProvider'
import { AFTER_WORK_REQUIRED_SLOTS } from './afterWorkflowModel'
import { buildAfterWorkOverviewPath, buildAfterWorkSlotPath } from './afterWorkPaths'
import { useAfterWorkflow } from './useAfterWorkflow'
import { useWorkflowPhotoPreviews } from './useWorkflowPhotoPreviews'
import {
  type WorkflowPhotoAutoOpenRouteState,
  useWorkflowPhotoAutoOpenRequest,
  withWorkflowPhotoAutoOpen,
} from './workflowPhotoAutoOpen'
import { buildExtraPhotoCameraPrompt } from './workflowCameraPrompt'
import type { AfterWorkRequiredSlotId, StartWorkEditorTarget, StartWorkPhotoTags, StartWorkPhotoVm } from './workflowTypes'

type AfterWorkFlowMode = 'guided-required' | 'manual-edit'
type AfterWorkEditorRouteState = WorkflowPhotoAutoOpenRouteState & {
  afterWorkFlowMode?: AfterWorkFlowMode
}

const REQUIRED_SLOT_ORDER: AfterWorkRequiredSlotId[] = ['room-after-demolition', 'work-area-after']

type AfterWorkEditorDraft = {
  targetKey: string
  tags: StartWorkPhotoTags
  file: File | null
  filePreviewUrl: string | null
}

function getNextRequiredSlotId(currentSlotId: AfterWorkRequiredSlotId): AfterWorkRequiredSlotId | null {
  const currentIndex = REQUIRED_SLOT_ORDER.indexOf(currentSlotId)
  if (currentIndex === -1 || currentIndex === REQUIRED_SLOT_ORDER.length - 1) {
    return null
  }

  return REQUIRED_SLOT_ORDER[currentIndex + 1]
}

function getFallbackLabel(
  slotId: AfterWorkRequiredSlotId | undefined,
  currentPhoto: StartWorkPhotoVm | null,
  defaultExtraLabel: string,
): string {
  if (slotId) {
    return AFTER_WORK_REQUIRED_SLOTS.find((slot) => slot.slotId === slotId)?.label ?? slotId
  }

  return currentPhoto?.alt ?? defaultExtraLabel
}

function createTags(label: string, currentPhoto: StartWorkPhotoVm | null): StartWorkPhotoTags {
  return {
    mainTag: currentPhoto?.mainTag ?? { kind: 'preset', value: label },
    additionalTags: currentPhoto?.additionalTags ?? [],
  }
}

function createDraft(targetKey: string, label: string, currentPhoto: StartWorkPhotoVm | null): AfterWorkEditorDraft {
  return {
    targetKey,
    tags: createTags(label, currentPhoto),
    file: null,
    filePreviewUrl: null,
  }
}

function createFilePreviewUrl(file: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
}

function revokeFilePreviewUrl(url: string | null) {
  if (url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

function buildEditorTarget(currentSlotId: AfterWorkRequiredSlotId | undefined, entryId: string | undefined): StartWorkEditorTarget | null {
  if (currentSlotId) {
    return { targetType: 'slot', targetId: currentSlotId }
  }

  return entryId ? { targetType: 'extra', targetId: entryId } : null
}

export function TaskWorkflowAfterEditorPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId, slotId, entryId } = useParams()
  const { t } = useI18n()
  const {
    afterWork,
    refreshWorkflow,
    saveAfterWorkEditorDraft,
  } = useAfterWorkflow(orderId)
  const [isSaving, setIsSaving] = useState(false)
  const currentSlotId = slotId as AfterWorkRequiredSlotId | undefined
  const routeTargetKey = currentSlotId ? `slot:${currentSlotId}` : (entryId ? `extra:${entryId}` : null)
  const routeState = location.state as AfterWorkEditorRouteState | null
  const flowMode = routeState?.afterWorkFlowMode ?? 'manual-edit'
  const currentSlot = useMemo(() => (
    currentSlotId
      ? (afterWork.requiredSlots.find((slot) => slot.slotId === currentSlotId) ?? null)
      : null
  ), [afterWork.requiredSlots, currentSlotId])
  const currentPhoto = useMemo(() => {
    if (currentSlotId) {
      return currentSlot?.photo ?? null
    }

    if (!entryId) {
      return null
    }

    return afterWork.extras.find((photo) => photo.entryId === entryId) ?? null
  }, [afterWork.extras, currentSlot, currentSlotId, entryId])
  const fallbackLabel = getFallbackLabel(currentSlotId, currentPhoto, t('workflow.after.review.extraFallbackLabel'))
  const cameraPrompt = useMemo(
    () => buildExtraPhotoCameraPrompt(fallbackLabel, t('workflow.after.review.contextLabel')),
    [fallbackLabel, t],
  )

  const [draft, setDraft] = useState<AfterWorkEditorDraft | null>(() => (
    routeTargetKey ? createDraft(routeTargetKey, fallbackLabel, currentPhoto) : null
  ))

  useEffect(() => {
    if (!routeTargetKey) {
      setDraft((previous) => {
        revokeFilePreviewUrl(previous?.filePreviewUrl ?? null)
        return null
      })
      return
    }

    setDraft((previous) => {
      if (!previous || previous.targetKey !== routeTargetKey) {
        revokeFilePreviewUrl(previous?.filePreviewUrl ?? null)
        return createDraft(routeTargetKey, fallbackLabel, currentPhoto)
      }

      return previous
    })
  }, [currentPhoto, fallbackLabel, routeTargetKey])

  useEffect(() => {
    return () => {
      revokeFilePreviewUrl(draft?.filePreviewUrl ?? null)
    }
  }, [draft?.filePreviewUrl])

  const previewUrls = useWorkflowPhotoPreviews(
    orderId,
    currentPhoto
      ? [{
          previewId: currentPhoto.entryId,
          mediaId: currentPhoto.mediaId,
          remoteMediaId: currentPhoto.mediaId,
          blobKey: currentPhoto.blobKey,
          contentType: currentPhoto.contentType,
          previewUrl: currentPhoto.previewUrl,
        }]
      : [],
    'after',
  )
  const committedPreviewSrc = currentPhoto ? (previewUrls[currentPhoto.entryId] ?? '') : ''
  const previewSrc = draft?.filePreviewUrl ?? committedPreviewSrc
  const hasDraftFile = !!draft?.file
  const reviewMode = hasDraftFile || !!currentPhoto
  usePwaBackGuard({
    enabled: hasDraftFile,
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: () => {
      revokeFilePreviewUrl(draft?.filePreviewUrl ?? null)
      setDraft((previous) => previous
        ? {
            ...previous,
            file: null,
            filePreviewUrl: null,
          }
        : previous)
    },
  })
  const {
    autoOpenCamera,
    autoOpenRequestKey,
    consumeWorkflowPhotoAutoOpen,
  } = useWorkflowPhotoAutoOpenRequest({
    location,
    navigate,
    targetKey: routeTargetKey,
    enabled: !!routeTargetKey
      && !currentPhoto
      && !hasDraftFile,
  })
  const confirmDisabled = isSaving || (!currentPhoto && !draft?.file)
  const confirmLabel = hasDraftFile
    ? currentPhoto
      ? t('workflow.after.review.confirmReplacement')
      : flowMode === 'guided-required'
        ? t('workflow.after.review.confirmAndContinue')
        : t('workflow.after.review.confirmAndReturnToOrder')
    : t('workflow.after.review.save')

  function discardLocalDraftPreview() {
    revokeFilePreviewUrl(draft?.filePreviewUrl ?? null)
  }

  function navigateToOverview(options: { replace?: boolean } = {}) {
    discardLocalDraftPreview()
    navigate(orderId ? buildAfterWorkOverviewPath(orderId) : '/tasks', {
      replace: options.replace ?? false,
    })
  }

  async function handleSelectedFile(file: File) {
    if (!routeTargetKey) {
      return
    }

    setDraft((previous) => {
      const baseDraft = previous?.targetKey === routeTargetKey ? previous : createDraft(routeTargetKey, fallbackLabel, currentPhoto)
      revokeFilePreviewUrl(baseDraft.filePreviewUrl)

      return {
        ...baseDraft,
        file,
        filePreviewUrl: createFilePreviewUrl(file),
      }
    })
  }

  async function handleConfirm() {
    const target = buildEditorTarget(currentSlotId, entryId)
    if (!target || !draft) {
      return
    }

    setIsSaving(true)
    try {
      await saveAfterWorkEditorDraft({
        target,
        file: draft.file,
        tags: draft.tags,
      })
      discardLocalDraftPreview()

      if (flowMode === 'guided-required' && currentSlotId && orderId) {
        const nextSlotId = getNextRequiredSlotId(currentSlotId)
        if (nextSlotId) {
          navigate(buildAfterWorkSlotPath(orderId, nextSlotId), {
            state: withWorkflowPhotoAutoOpen({ afterWorkFlowMode: 'guided-required' satisfies AfterWorkFlowMode }),
          })
          return
        }
      }

      navigateToOverview()
    } finally {
      setIsSaving(false)
    }
  }

  if (afterWork.guardState !== 'ready') {
    return (
      <PwaPhotoStepLayout contentMaxWidth="xl">
        <Button variant="secondary" onClick={() => void refreshWorkflow()}>
          {t('workflow.after.review.refresh')}
        </Button>
      </PwaPhotoStepLayout>
    )
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (!afterWork.canEdit && !afterWork.submitPending) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  if (!reviewMode) {
    return (
      <PwaPhotoStepLayout testId="pwa-after-work-editor-page" tone="camera" contentMaxWidth="xl">
        <WorkflowPhotoCaptureStage
          badge={<Camera className="h-8 w-8 text-white" />}
          title={t('workflow.after.review.captureTitle')}
          body={fallbackLabel}
          triggerLabel={t('workflow.after.review.useCamera')}
          onFileSelected={handleSelectedFile}
          testId="pwa-after-work-editor-capture-card"
          triggerTestId="pwa-after-work-editor-trigger"
          fileInputTestId="pwa-after-work-editor-file-input"
          cameraPrompt={cameraPrompt}
          autoOpenCamera={autoOpenCamera}
          autoOpenRequestKey={autoOpenRequestKey}
          onAutoOpenConsumed={consumeWorkflowPhotoAutoOpen}
          onAutoOpenCancelled={() => navigateToOverview({ replace: true })}
        />
      </PwaPhotoStepLayout>
    )
  }

  return (
    <PwaPhotoStepLayout testId="pwa-after-work-editor-page" contentMaxWidth="xl">
      <WorkflowPhotoReviewStage
        testId="pwa-after-work-review-page"
        badge={
          <>
            <Tags className="h-4 w-4" />
            {t('workflow.after.review.badge')}
          </>
        }
        title={fallbackLabel}
        body={t('workflow.after.review.body')}
        previewSrc={previewSrc}
        previewAlt={currentPhoto?.alt ?? fallbackLabel}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        previewTestId="pwa-after-work-review-preview"
        primaryAction={(
          <Button
            testId="pwa-after-work-review-confirm"
            leftIcon={<Check className="h-4 w-4" />}
            onClick={() => void handleConfirm()}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        )}
        secondaryAction={(
          <WorkflowPhotoCaptureButton
            testId="pwa-after-work-review-replace"
            variant="secondary"
            fileInputTestId="pwa-after-work-editor-file-input"
            onFileSelected={handleSelectedFile}
            cameraPrompt={cameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {currentPhoto ? t('workflow.after.review.replacePhoto') : t('workflow.after.review.useCamera')}
          </WorkflowPhotoCaptureButton>
        )}
        footerNote={(
          <p className="text-xs text-muted">
            {t('workflow.after.review.footerLabel')} {draft?.tags.mainTag?.value ?? fallbackLabel}
          </p>
        )}
      />
    </PwaPhotoStepLayout>
  )
}
