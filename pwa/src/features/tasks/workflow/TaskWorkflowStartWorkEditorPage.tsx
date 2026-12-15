import { Button, Callout } from '@remodul/ui-web'
import { Camera, Check, Tags } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../../app/shell/PwaBackGuardContext'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import { WorkflowPhotoCaptureStage, WorkflowPhotoReviewStage } from './WorkflowPhotoStage'
import { buildStartWorkOverviewPath, buildStartWorkSlotPath } from './startWorkPaths'
import { hasChangedStartWorkTagSelection } from './startWorkTagSelection'
import { useTaskWorkflow } from './useTaskWorkflow'
import { useWorkflowPhotoPreviews } from './useWorkflowPhotoPreviews'
import { buildExtraPhotoCameraPrompt, buildStartWorkCameraPrompt } from './workflowCameraPrompt'
import {
  type WorkflowPhotoAutoOpenRouteState,
  useWorkflowPhotoAutoOpenRequest,
  withWorkflowPhotoAutoOpen,
} from './workflowPhotoAutoOpen'
import {
  removeStartWorkDraftTag,
  toggleStartWorkDraftPresetTag,
  upsertStartWorkDraftCustomTag,
} from './workflowSessionStore'
import type { StartWorkEditorTarget, StartWorkPhotoTags, StartWorkPhotoVm, StartWorkRequiredSlotId } from './workflowTypes'

type StartWorkFlowMode = 'guided-required' | 'manual-edit'
type StartWorkEditorRouteState = WorkflowPhotoAutoOpenRouteState & {
  startWorkFlowMode?: StartWorkFlowMode
}

const REQUIRED_SLOT_ORDER: StartWorkRequiredSlotId[] = ['worksite', 'main-element', 'surroundings']

function getNextRequiredSlotId(currentSlotId: StartWorkRequiredSlotId): StartWorkRequiredSlotId | null {
  const currentIndex = REQUIRED_SLOT_ORDER.indexOf(currentSlotId)
  if (currentIndex === -1 || currentIndex === REQUIRED_SLOT_ORDER.length - 1) {
    return null
  }

  return REQUIRED_SLOT_ORDER[currentIndex + 1]
}

const TAG_OPTIONS = [
  { value: 'stan-ogolny' },
  { value: 'punkt-demontazu' },
  { value: 'mocowanie' },
  { value: 'instalacja' },
  { value: 'otoczenie' },
  { value: 'dojscie' },
  { value: 'ryzyko' },
  { value: 'uszkodzenie' },
] as const

type StartWorkEditorDraft = {
  targetKey: string
  baselineTags: StartWorkPhotoTags
  tags: StartWorkPhotoTags
  file: File | null
  filePreviewUrl: string | null
}

function getPresetTagLabel(t: ReturnType<typeof useI18n>['t'], value: string): string {
  switch (value) {
    case 'stan-ogolny':
      return t('workflow.startWork.review.tags.stanOgolny')
    case 'punkt-demontazu':
      return t('workflow.startWork.review.tags.punktDemontazu')
    case 'mocowanie':
      return t('workflow.startWork.review.tags.mocowanie')
    case 'instalacja':
      return t('workflow.startWork.review.tags.instalacja')
    case 'otoczenie':
      return t('workflow.startWork.review.tags.otoczenie')
    case 'dojscie':
      return t('workflow.startWork.review.tags.dojscie')
    case 'ryzyko':
      return t('workflow.startWork.review.tags.ryzyko')
    case 'uszkodzenie':
      return t('workflow.startWork.review.tags.uszkodzenie')
    default:
      return value
  }
}

function isTagSelected(tags: StartWorkPhotoTags, value: string): boolean {
  return tags.mainTag?.value === value || tags.additionalTags.some((tag) => tag.value === value)
}

function cloneTags(tags: StartWorkPhotoTags): StartWorkPhotoTags {
  return {
    mainTag: tags.mainTag ? { ...tags.mainTag } : null,
    additionalTags: tags.additionalTags.map((tag) => ({ ...tag })),
  }
}

function getPhotoTags(photo: StartWorkPhotoVm | null): StartWorkPhotoTags {
  return {
    mainTag: photo?.mainTag ? { ...photo.mainTag } : null,
    additionalTags: photo?.additionalTags.map((tag) => ({ ...tag })) ?? [],
  }
}

function createDraft(targetKey: string, currentPhoto: StartWorkPhotoVm | null): StartWorkEditorDraft {
  const baselineTags = getPhotoTags(currentPhoto)

  return {
    targetKey,
    baselineTags,
    tags: cloneTags(baselineTags),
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

function buildEditorTarget(currentSlotId: StartWorkRequiredSlotId | undefined, entryId: string | undefined): StartWorkEditorTarget | null {
  if (currentSlotId) {
    return { targetType: 'slot', targetId: currentSlotId }
  }

  return entryId ? { targetType: 'extra', targetId: entryId } : null
}

function DraftTagCloud({
  tags,
  onTogglePreset,
}: {
  tags: StartWorkPhotoTags
  onTogglePreset: (value: string) => void
}) {
  const { t } = useI18n()

  return (
    <div className="flex flex-wrap gap-2">
      {TAG_OPTIONS.map((tag) => {
        const selected = isTagSelected(tags, tag.value)
        return (
          <button
            key={tag.value}
            type="button"
            className={[
              'ui-focus-ring rounded-full border px-3 py-2 text-sm font-semibold transition',
              selected
                ? 'border-primary bg-primary text-white'
                : 'border-border bg-surface text-ink hover:border-primary/35',
            ].join(' ')}
            onClick={() => onTogglePreset(tag.value)}
          >
            {getPresetTagLabel(t, tag.value)}
          </button>
        )
      })}
    </div>
  )
}

export function TaskWorkflowStartWorkEditorPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId, slotId, entryId } = useParams()
  const { t } = useI18n()
  const {
    startWork,
    refreshWorkflow,
    saveStartWorkEditorDraft,
  } = useTaskWorkflow(orderId)
  const [customTag, setCustomTag] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const currentSlotId = slotId as StartWorkRequiredSlotId | undefined
  const routeTargetKey = currentSlotId ? `slot:${currentSlotId}` : (entryId ? `extra:${entryId}` : null)
  const routeState = location.state as StartWorkEditorRouteState | null
  const flowMode = routeState?.startWorkFlowMode ?? 'manual-edit'
  const currentSlot = useMemo(() => (
    currentSlotId
      ? (startWork.requiredSlots.find((slot) => slot.slotId === currentSlotId) ?? null)
      : null
  ), [currentSlotId, startWork.requiredSlots])

  const currentPhoto = useMemo(() => {
    if (currentSlotId) {
      return currentSlot?.photo ?? null
    }

    if (!entryId) {
      return null
    }

    return startWork.extras.find((photo) => photo.entryId === entryId) ?? null
  }, [currentSlot, currentSlotId, entryId, startWork.extras])
  const cameraPrompt = currentSlotId && currentSlot
    ? buildStartWorkCameraPrompt(currentSlotId, currentSlot.label)
    : buildExtraPhotoCameraPrompt(currentPhoto?.alt ?? t('workflow.during.object.extraBadge'))

  const [draft, setDraft] = useState<StartWorkEditorDraft | null>(() => (
    routeTargetKey ? createDraft(routeTargetKey, currentPhoto) : null
  ))
  const currentPhotoBaselineKey = JSON.stringify({
    entryId: currentPhoto?.entryId ?? null,
    mediaId: currentPhoto?.mediaId ?? null,
    mainTag: currentPhoto?.mainTag ?? null,
    additionalTags: currentPhoto?.additionalTags ?? [],
  })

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
        return createDraft(routeTargetKey, currentPhoto)
      }

      const currentBaseline = getPhotoTags(currentPhoto)
      const isDirty = !!previous.file || hasChangedStartWorkTagSelection(previous.baselineTags, previous.tags)
      if (!isDirty && hasChangedStartWorkTagSelection(previous.baselineTags, currentBaseline)) {
        return createDraft(routeTargetKey, currentPhoto)
      }

      return previous
    })
  }, [currentPhoto, currentPhotoBaselineKey, routeTargetKey])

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
  )
  const committedPreviewSrc = currentPhoto ? (previewUrls[currentPhoto.entryId] ?? '') : ''
  const previewSrc = draft?.filePreviewUrl ?? committedPreviewSrc
  const activeTags = draft?.tags ?? { mainTag: null, additionalTags: [] }
  const tagDirty = !!draft && hasChangedStartWorkTagSelection(draft.baselineTags, draft.tags)
  const hasDraftFile = !!draft?.file
  const hasDraftChanges = hasDraftFile || tagDirty
  const reviewMode = hasDraftFile || !!currentPhoto
  usePwaBackGuard({
    enabled: hasDraftChanges,
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: () => {
      revokeFilePreviewUrl(draft?.filePreviewUrl ?? null)
      setDraft((previous) => previous
        ? {
            ...previous,
            tags: cloneTags(previous.baselineTags),
            file: null,
            filePreviewUrl: null,
          }
        : previous)
    },
  })
  const missingMainTag = reviewMode && !activeTags.mainTag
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
  const confirmDisabled = isSaving || !activeTags.mainTag || (!currentPhoto && !draft?.file)
  const confirmLabel = hasDraftFile
    ? currentPhoto
      ? t('workflow.startWork.review.confirmReplacement')
      : flowMode === 'guided-required'
        ? t('workflow.startWork.review.confirmAndContinue')
        : t('workflow.startWork.review.confirmAndReturnToOrder')
    : t('workflow.startWork.review.saveChanges')

  function discardLocalDraftPreview() {
    revokeFilePreviewUrl(draft?.filePreviewUrl ?? null)
  }

  function navigateToOverview(options: { replace?: boolean } = {}) {
    discardLocalDraftPreview()
    navigate(orderId ? buildStartWorkOverviewPath(orderId) : '/tasks', {
      replace: options.replace ?? false,
    })
  }

  async function handleSelectedFile(file: File) {
    if (!routeTargetKey) {
      return
    }

    setDraft((previous) => {
      const baseDraft = previous?.targetKey === routeTargetKey ? previous : createDraft(routeTargetKey, currentPhoto)
      revokeFilePreviewUrl(baseDraft.filePreviewUrl)

      return {
        ...baseDraft,
        file,
        filePreviewUrl: createFilePreviewUrl(file),
      }
    })
  }

  function handleTogglePreset(value: string) {
    setDraft((previous) => previous
      ? {
          ...previous,
          tags: toggleStartWorkDraftPresetTag(previous.tags, value),
        }
      : previous)
  }

  function handleAddCustomTag() {
    setDraft((previous) => previous
      ? {
          ...previous,
          tags: upsertStartWorkDraftCustomTag(previous.tags, customTag),
        }
      : previous)
    setCustomTag('')
  }

  function handleRemoveTag(kind: string, value: string) {
    setDraft((previous) => previous
      ? {
          ...previous,
          tags: removeStartWorkDraftTag(previous.tags, kind, value),
        }
      : previous)
  }

  async function handleConfirm() {
    const target = buildEditorTarget(currentSlotId, entryId)
    if (!target || !draft) {
      return
    }

    setIsSaving(true)
    try {
      if (hasDraftChanges) {
        await saveStartWorkEditorDraft({
          target,
          file: draft.file,
          tags: draft.tags,
        })
      }
      discardLocalDraftPreview()

      if (flowMode === 'guided-required' && currentSlotId && orderId) {
        const nextSlotId = getNextRequiredSlotId(currentSlotId)

        if (nextSlotId) {
          navigate(buildStartWorkSlotPath(orderId, nextSlotId), {
            state: withWorkflowPhotoAutoOpen({ startWorkFlowMode: 'guided-required' satisfies StartWorkFlowMode }),
          })
          return
        }
      }

      navigateToOverview()
    } finally {
      setIsSaving(false)
    }
  }

  if (startWork.guardState !== 'ready') {
    return (
      <PwaPhotoStepLayout contentMaxWidth="xl">
        <StartWorkGuardBlocker guardState={startWork.guardState} onRetry={() => void refreshWorkflow()} />
      </PwaPhotoStepLayout>
    )
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (!startWork.canEdit && !startWork.submitPending) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  if (!reviewMode) {
    return (
      <PwaPhotoStepLayout testId="pwa-start-work-editor-page" tone="camera" contentMaxWidth="xl">
        <WorkflowPhotoCaptureStage
          badge={<Camera className="h-8 w-8 text-white" />}
          title={t('workflow.startWork.capture.readyTitle')}
          body={t('workflow.startWork.capture.readyBody')}
          triggerLabel={t('workflow.startWork.capture.useSystemCamera')}
          onFileSelected={handleSelectedFile}
          testId="pwa-start-work-editor-capture-card"
          triggerTestId="pwa-start-work-editor-trigger"
          fileInputTestId="pwa-start-work-editor-file-input"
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
    <PwaPhotoStepLayout testId="pwa-start-work-editor-page" contentMaxWidth="xl">
      <WorkflowPhotoReviewStage
        testId="pwa-start-work-review-page"
        badge={
          <>
            <Tags className="h-4 w-4" />
            {t('workflow.startWork.review.badge')}
          </>
        }
        title={t('workflow.startWork.review.title')}
        body={t('workflow.startWork.review.body')}
        previewSrc={previewSrc}
        previewAlt={currentPhoto?.alt ?? t('workflow.startWork.review.previewAlt')}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        previewTestId="pwa-start-work-review-preview"
        primaryAction={(
          <Button
            testId="pwa-start-work-review-confirm"
            leftIcon={<Check className="h-4 w-4" />}
            onClick={() => void handleConfirm()}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        )}
        secondaryAction={(
          <WorkflowPhotoCaptureButton
            testId="pwa-start-work-review-replace"
            variant="secondary"
            fileInputTestId="pwa-start-work-editor-file-input"
            onFileSelected={handleSelectedFile}
            cameraPrompt={cameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {currentPhoto ? t('workflow.startWork.review.replacePhoto') : t('workflow.startWork.capture.useSystemCamera')}
          </WorkflowPhotoCaptureButton>
        )}
        footerNote={missingMainTag || hasDraftChanges ? (
          <div className="grid gap-2">
            {missingMainTag ? (
              <div data-testid="pwa-start-work-review-tag-blocker" role="status">
                <Callout tone="warning">{t('workflow.startWork.review.mainTagRequired')}</Callout>
              </div>
            ) : null}
            {hasDraftChanges ? (
              <p className="text-xs text-muted">{t('workflow.startWork.review.confirmHint')}</p>
            ) : null}
          </div>
        ) : undefined}
      >
        <DraftTagCloud tags={activeTags} onTogglePreset={handleTogglePreset} />

          <div className="flex gap-2">
            <input
              value={customTag}
              onChange={(event) => setCustomTag(event.target.value)}
              placeholder={t('workflow.startWork.review.customTagPlaceholder')}
              className="min-h-12 flex-1 rounded-control border border-border bg-surface px-3 text-sm text-ink"
            />
            <Button variant="secondary" onClick={handleAddCustomTag} disabled={!customTag.trim()}>
              {t('workflow.startWork.review.addCustomTag')}
            </Button>
          </div>

          {activeTags.mainTag || activeTags.additionalTags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {activeTags.mainTag ? (
                <button
                  type="button"
                  className="ui-focus-ring rounded-full border border-primary/25 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary"
                  onClick={() => handleRemoveTag(activeTags.mainTag!.kind, activeTags.mainTag!.value)}
                >
                  {activeTags.mainTag.value}
                </button>
              ) : null}
              {activeTags.additionalTags.map((tag) => (
                <button
                  key={`${tag.kind}:${tag.value}`}
                  type="button"
                  className="ui-focus-ring rounded-full border border-border bg-surface-2 px-3 py-2 text-sm font-semibold text-ink"
                  onClick={() => handleRemoveTag(tag.kind, tag.value)}
                >
                  {tag.value}
                </button>
              ))}
            </div>
          ) : null}
      </WorkflowPhotoReviewStage>
    </PwaPhotoStepLayout>
  )
}
