import { useEffect, useRef, useState } from 'react'
import { Button, Callout, Card, TextareaAutoGrow } from '@remodul/ui-web'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../../app/shell/PwaBackGuardContext'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaBottomSheet, PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import {
  buildDuringWorkflowObjectShotPath,
  buildDuringWorkflowOverviewPath,
} from './duringPaths'
import { buildExtraPhotoCameraPrompt } from './workflowCameraPrompt'
import { withWorkflowPhotoAutoOpen } from './workflowPhotoAutoOpen'
import type {
  DuringObjectDetailShotVm,
  DuringObjectExtraPhotoVm,
  DuringShotKey,
} from './duringWorkflowTypes'
import { isDuringWorkflowOpen, useDuringWorkflow } from './useDuringWorkflow'
import { useWarehouseDeliveryObjectCatalog } from './useWarehouseDeliveryObjectCatalog'
import {
  DuringObjectExtraCaptureStep,
  DuringObjectExtraPreviewStep,
  DuringObjectExtraReviewStep,
} from './TaskWorkflowDuringObjectExtraPhotoSteps'
import {
  DuringObjectOverviewStep,
} from './TaskWorkflowDuringObjectSections'

type ActiveExtraState =
  | {
      stage: 'capture'
      replaceTargetId: string | null
      autoOpenCamera: boolean
    }
  | {
      stage: 'preview'
      photo: DuringObjectExtraPhotoVm
    }
  | {
      stage: 'review'
      file: File
      previewUrl: string
      replaceTargetId: string | null
    }

function getRequiredProgressPercent(completed: number, total: number) {
  if (total <= 0) {
    return 0
  }

  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)))
}

export function TaskWorkflowDuringObjectPage() {
  const navigate = useNavigate()
  const { orderId, objectId } = useParams()
  const { t } = useI18n()
  const {
    workflow,
    guardState,
    objectDetail,
    refreshWorkflow,
    saveObjectExtraPhoto,
    cancelObjectWithReason,
    restoreCancelledObject,
    setObjectIdentityDraft,
    updateObjectIdentity,
    discardObjectDraft,
    deleteObject,
  } = useDuringWorkflow(orderId)
  const [activeExtraState, setActiveExtraState] = useState<ActiveExtraState | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [extraSaveError, setExtraSaveError] = useState<string | null>(null)
  const [objectName, setObjectName] = useState('')
  const [isClientWarehouse, setIsClientWarehouse] = useState(false)
  const [isMissingOnStore, setIsMissingOnStore] = useState(false)
  const [cancellationDialogOpen, setCancellationDialogOpen] = useState(false)
  const [cancellationReason, setCancellationReason] = useState('')
  const [cancellationError, setCancellationError] = useState<string | null>(null)
  const [isSavingCancellation, setIsSavingCancellation] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const currentOrderId = orderId ?? ''
  const currentObjectId = objectId ?? ''
  const detail = objectId ? objectDetail(objectId) : null
  const objectCatalog = useWarehouseDeliveryObjectCatalog()
  const lastSyncedDetailRef = useRef<{
    name: string
    isClientWarehouse: boolean
    isMissingOnStore: boolean
  } | null>(null)

  usePwaBackGuard({
    enabled: activeExtraState?.stage === 'review',
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: () => {
      if (activeExtraState?.stage === 'review' && activeExtraState.previewUrl) {
        URL.revokeObjectURL(activeExtraState.previewUrl)
      }
      setExtraSaveError(null)
      setActiveExtraState(null)
    },
  })

  useEffect(() => {
    if (!detail) {
      return
    }

    const previous = lastSyncedDetailRef.current
    const isFirstSync = previous === null
    const nameChanged = isFirstSync || previous.name !== detail.name
    const clientWarehouseChanged = isFirstSync || previous.isClientWarehouse !== detail.isClientWarehouse
    const missingOnStoreChanged = isFirstSync || previous.isMissingOnStore !== detail.isMissingOnStore

    if (nameChanged) {
      setObjectName(detail.name)
    }
    if (clientWarehouseChanged) {
      setIsClientWarehouse(detail.isClientWarehouse)
    }
    if (missingOnStoreChanged) {
      setIsMissingOnStore(detail.isMissingOnStore)
    }

    lastSyncedDetailRef.current = {
      name: detail.name,
      isClientWarehouse: detail.isClientWarehouse,
      isMissingOnStore: detail.isMissingOnStore,
    }
  }, [detail])

  if (!orderId || !objectId) {
    return <Navigate to="/tasks" replace />
  }

  if (guardState !== 'ready') {
    return (
      <PwaPhotoStepLayout testId="pwa-during-object-page" contentMaxWidth="xl">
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

  const resolvedDetail = detail
  const requiredProgressPercent = getRequiredProgressPercent(
    resolvedDetail.requiredCompleted,
    resolvedDetail.requiredShots.length,
  )
  const nextExtraPhotoLabel = `${t('workflow.during.object.extraBadge')} ${resolvedDetail.extraPhotos.length + 1}`
  const nextExtraPhotoCameraPrompt = buildExtraPhotoCameraPrompt(nextExtraPhotoLabel, resolvedDetail.name)

  function navigateToObjectList() {
    void discardObjectDraft(currentObjectId).finally(() => navigate(buildDuringWorkflowOverviewPath(currentOrderId)))
  }

  function handleSelectedExtraFile(file: File) {
    setExtraSaveError(null)
    setActiveExtraState((current) => {
      const replaceTargetId = current?.stage === 'preview'
        ? (current.photo.canReplace ? current.photo.id : null)
        : (current?.replaceTargetId ?? null)
      if (current?.stage === 'review' && current.previewUrl) {
        URL.revokeObjectURL(current.previewUrl)
      }

      return {
        stage: 'review',
        file,
        previewUrl: URL.createObjectURL(file),
        replaceTargetId,
      }
    })
  }

  async function handleConfirmExtraPhoto() {
    if (activeExtraState?.stage !== 'review') {
      return
    }

    setIsSaving(true)
    try {
      await saveObjectExtraPhoto(currentObjectId, activeExtraState.file, activeExtraState.replaceTargetId ?? undefined)
      setExtraSaveError(null)
      if (activeExtraState.previewUrl) {
        URL.revokeObjectURL(activeExtraState.previewUrl)
      }
      setActiveExtraState(null)
    } catch {
      setExtraSaveError(t('workflow.during.shot.saveError'))
    } finally {
      setIsSaving(false)
    }
  }

  function openExtraPreview(photo: DuringObjectExtraPhotoVm) {
    setExtraSaveError(null)
    setActiveExtraState({
      stage: 'preview',
      photo,
    })
  }

  function openRequiredShot(
    shotKey: DuringShotKey,
    interactionKind: DuringObjectDetailShotVm['interactionKind'],
    options: { flowMode?: 'guided' | 'manual'; openCameraImmediately?: boolean } = {},
  ) {
    if (!resolvedDetail.canCaptureRequiredShots || interactionKind === 'locked') {
      return
    }

    const state = {
      flowMode: options.flowMode ?? (interactionKind === 'next' ? 'guided' : 'manual'),
      initialStage: interactionKind === 'preview' ? 'preview' : 'capture',
    }

    navigate(
      buildDuringWorkflowObjectShotPath(currentOrderId, currentObjectId, shotKey),
      {
        state: options.openCameraImmediately ? withWorkflowPhotoAutoOpen(state) : state,
      },
    )
  }

  async function handlePrimaryAction() {
    if (!resolvedDetail.primaryAction.enabled) {
      return
    }

    if (resolvedDetail.primaryAction.kind === 'add-extra-photo') {
      setExtraSaveError(null)
      setActiveExtraState({ stage: 'capture', replaceTargetId: null, autoOpenCamera: true })
      return
    }

    openRequiredShot(resolvedDetail.primaryAction.shotKey, 'next', { flowMode: 'guided', openCameraImmediately: true })
  }

  async function handleConfirmCancellation() {
    const normalizedReason = cancellationReason.trim()
    if (normalizedReason.length < 10) {
      setCancellationError(t('workflow.during.object.cancelled.validation'))
      return
    }

    setIsSavingCancellation(true)
    setCancellationError(null)
    try {
      await cancelObjectWithReason(currentObjectId, normalizedReason)
      setCancellationDialogOpen(false)
    } catch {
      setCancellationError(t('workflow.during.object.cancelled.saveError'))
    } finally {
      setIsSavingCancellation(false)
    }
  }

  async function handleConfirmDelete() {
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteObject(currentObjectId)
      setDeleteDialogOpen(false)
      navigate(buildDuringWorkflowOverviewPath(currentOrderId))
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : t('workflow.during.object.delete.saveError')
      setDeleteError(message)
    } finally {
      setIsDeleting(false)
    }
  }

  async function handleRestoreCancellation() {
    setCancellationError(null)
    setIsSavingCancellation(true)
    try {
      await restoreCancelledObject(currentObjectId)
      setCancellationDialogOpen(false)
    } catch {
      setCancellationError(t('workflow.during.object.cancelled.restoreError'))
    } finally {
      setIsSavingCancellation(false)
    }
  }

  if (activeExtraState?.stage === 'capture') {
    return (
      <DuringObjectExtraCaptureStep
        autoOpenCamera={activeExtraState.autoOpenCamera}
        cameraPrompt={nextExtraPhotoCameraPrompt}
        onAutoOpenCancelled={() => setActiveExtraState(null)}
        onCancel={() => setActiveExtraState(null)}
        onFileSelected={handleSelectedExtraFile}
      />
    )
  }

  if (activeExtraState?.stage === 'preview') {
    return (
      <DuringObjectExtraPreviewStep
        detailName={resolvedDetail.name}
        photo={activeExtraState.photo}
        onBack={() => setActiveExtraState(null)}
        onFileSelected={handleSelectedExtraFile}
      />
    )
  }

  if (activeExtraState?.stage === 'review') {
    const reviewedExtraPhotoLabel = activeExtraState.replaceTargetId
      ? (resolvedDetail.extraPhotos.find((photo) => photo.id === activeExtraState.replaceTargetId)?.label ?? nextExtraPhotoLabel)
      : nextExtraPhotoLabel
    const extraReviewCameraPrompt = buildExtraPhotoCameraPrompt(reviewedExtraPhotoLabel, resolvedDetail.name)

    return (
      <DuringObjectExtraReviewStep
        cameraPrompt={extraReviewCameraPrompt}
        extraSaveError={extraSaveError}
        isSaving={isSaving}
        onCancel={() => {
          setExtraSaveError(null)
          if (activeExtraState.previewUrl) {
            URL.revokeObjectURL(activeExtraState.previewUrl)
          }
          setActiveExtraState(
            activeExtraState.replaceTargetId
              ? {
                  stage: 'preview',
                  photo: resolvedDetail.extraPhotos.find((photo) => photo.id === activeExtraState.replaceTargetId) ?? {
                    id: activeExtraState.replaceTargetId,
                    label: t('workflow.during.object.extraBadge'),
                    previewUrl: null,
                    source: 'local',
                    canReplace: true,
                  },
                }
              : { stage: 'capture', replaceTargetId: null, autoOpenCamera: false },
          )
        }}
        onConfirm={() => void handleConfirmExtraPhoto()}
        onFileSelected={handleSelectedExtraFile}
        previewUrl={activeExtraState.previewUrl}
      />
    )
  }

  return (
    <PwaPhotoStepLayout testId="pwa-during-object-page" contentMaxWidth="xl">
      <DuringObjectOverviewStep
        detail={resolvedDetail}
        objectCatalogItems={objectCatalog.items}
        objectCatalogStatus={objectCatalog.status}
        isClientWarehouse={isClientWarehouse}
        isMissingOnStore={isMissingOnStore}
        objectName={objectName}
        onAddExtraPhoto={() => {
          setExtraSaveError(null)
          setActiveExtraState({ stage: 'capture', replaceTargetId: null, autoOpenCamera: true })
        }}
        onCancelObject={() => {
          setCancellationReason(resolvedDetail.cancellationReason ?? '')
          setCancellationError(null)
          setCancellationDialogOpen(true)
        }}
        onClientWarehouseChange={(checked) => {
          setIsClientWarehouse(checked)
          void updateObjectIdentity(currentObjectId, { name: objectName, isClientWarehouse: checked, isMissingOnStore })
        }}
        onEditCancellation={() => {
          setCancellationReason(resolvedDetail.cancellationReason ?? '')
          setCancellationError(null)
          setCancellationDialogOpen(true)
        }}
        onMissingOnStoreChange={(checked) => {
          setIsMissingOnStore(checked)
          void updateObjectIdentity(currentObjectId, { name: objectName, isClientWarehouse, isMissingOnStore: checked })
        }}
        onNameBlur={() => void updateObjectIdentity(currentObjectId, { name: objectName, isClientWarehouse, isMissingOnStore })}
        onNameChange={(value) => {
          setObjectName(value)
          setObjectIdentityDraft(currentObjectId, {
            name: value,
            isClientWarehouse,
            isMissingOnStore,
          })
        }}
        onNameSelect={(value) => {
          setObjectName(value)
          void updateObjectIdentity(currentObjectId, { name: value, isClientWarehouse, isMissingOnStore })
        }}
        onOpenExtraPreview={openExtraPreview}
        onOpenRequiredShot={openRequiredShot}
        onPrimaryAction={() => void handlePrimaryAction()}
        onReturnToList={navigateToObjectList}
        onRestoreCancellation={() => void handleRestoreCancellation()}
        onDeleteObject={() => {
          setDeleteError(null)
          setDeleteDialogOpen(true)
        }}
        requiredProgressPercent={requiredProgressPercent}
      />
      {deleteDialogOpen ? (
        <PwaBottomSheet testId="pwa-during-object-delete-dialog" labelledBy="during-object-delete-title">
          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 id="during-object-delete-title" className="text-lg font-semibold text-ink">
                {t('workflow.during.object.delete.dialogTitle')}
              </h2>
              <p className="text-sm leading-6 text-muted">
                {t('workflow.during.object.delete.body')}
              </p>
            </div>
            {deleteError ? (
              <Callout tone="danger" role="alert">
                {deleteError}
              </Callout>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                data-testid="pwa-during-object-delete-cancel"
                variant="secondary"
                disabled={isDeleting}
                onClick={() => setDeleteDialogOpen(false)}
              >
                {t('workflow.during.object.delete.cancel')}
              </Button>
              <Button
                data-testid="pwa-during-object-delete-confirm"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {t('workflow.during.object.delete.confirm')}
              </Button>
            </div>
          </Card>
        </PwaBottomSheet>
      ) : null}
      {cancellationDialogOpen ? (
        <PwaBottomSheet testId="pwa-during-object-cancel-dialog" labelledBy="during-object-cancel-title">
          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 id="during-object-cancel-title" className="text-lg font-semibold text-ink">
                {t('workflow.during.object.cancelled.dialogTitle')}
              </h2>
            </div>
            {cancellationError ? (
              <Callout tone="danger" role="alert">
                {cancellationError}
              </Callout>
            ) : null}
            <TextareaAutoGrow
              id="during-object-cancel-reason"
              testId="pwa-during-object-cancel-reason"
              label={t('workflow.during.object.cancelled.reasonLabel')}
              value={cancellationReason}
              minRows={4}
              onChange={(event) => {
                setCancellationReason(event.currentTarget.value)
                if (cancellationError) {
                  setCancellationError(null)
                }
              }}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                data-testid="pwa-during-object-cancel-back"
                variant="secondary"
                disabled={isSavingCancellation}
                onClick={() => setCancellationDialogOpen(false)}
              >
                {t('workflow.during.object.cancelled.backToPhotos')}
              </Button>
              <Button
                data-testid="pwa-during-object-cancel-confirm"
                disabled={isSavingCancellation}
                onClick={() => void handleConfirmCancellation()}
              >
                {t('workflow.during.object.cancelled.confirm')}
              </Button>
            </div>
          </Card>
        </PwaBottomSheet>
      ) : null}
    </PwaPhotoStepLayout>
  )
}
