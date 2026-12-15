import { Button, Callout, Card } from '@remodul/ui-web'
import { Camera, Check, ImagePlus, LockKeyhole, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { usePwaBackGuard } from '../../app/shell/PwaBackGuardContext'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaPhotoStepLayout } from '../../shared/ui/PwaMobileLayout'
import { WarehousemanAuthenticatedPreviewImage } from './WarehousemanAuthenticatedPreviewImage'
import { useAuth } from '../auth/AuthContext'
import {
  WorkflowPhotoCaptureStage,
  WorkflowPhotoReviewStage,
} from '../tasks/workflow/WorkflowPhotoStage'
import { WorkflowPhotoCaptureButton } from '../tasks/workflow/WorkflowPhotoCaptureButton'
import {
  type WorkflowPhotoAutoOpenRouteState,
  useWorkflowPhotoAutoOpenRequest,
  withWorkflowPhotoAutoOpen,
} from '../tasks/workflow/workflowPhotoAutoOpen'
import { useWarehousemanReceiptDraft } from './useWarehousemanReceiptDraft'
import { mergeWarehousemanReceiptSlots } from './warehousemanReceiptDraft'
import { useWarehousemanTasksRuntime } from './WarehousemanTasksRuntimeContext'
import { createWarehousemanObjectDetailKey } from './warehousemanTasksRuntimeHelpers'
import {
  buildWarehousemanObjectPath,
  buildWarehousemanReceiptSlotPath,
  buildWarehousemanReceiptSlots,
  getNextMissingWarehousemanReceiptSlot,
  getWarehousemanReceiptSlotLabel,
  getWarehousemanReceiptSlotProgress,
  isWarehousemanReceiptSlotKey,
  type WarehousemanReceiptSlotKey,
} from './warehousemanReceiptSlots'

type WarehousemanReceiptSlotFlowMode = 'guided' | 'manual'
type WarehousemanReceiptSlotStage = 'capture' | 'preview' | 'review'

type WarehousemanReceiptSlotRouteState = WorkflowPhotoAutoOpenRouteState & {
  flowMode?: WarehousemanReceiptSlotFlowMode
}

function createFilePreviewUrl(file: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
}

function revokeFilePreviewUrl(url: string | null | undefined) {
  if (url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

export function WarehousemanReceiptSlotPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId, objectId, slotKey } = useParams()
  const [searchParams] = useSearchParams()
  const { t } = useI18n()
  const { session } = useAuth()
  const {
    isHydrated,
    objectDetailsByKey,
    syncState,
    refreshObjectDetail,
  } = useWarehousemanTasksRuntime()
  const currentSlotKey = isWarehousemanReceiptSlotKey(slotKey) ? slotKey : null
  const routeState = location.state as WarehousemanReceiptSlotRouteState | null
  const objectKey = orderId && objectId ? createWarehousemanObjectDetailKey(orderId, objectId) : null
  const detail = objectKey ? objectDetailsByKey[objectKey] : null
  const { saveSlot, draft: receiptDraft } = useWarehousemanReceiptDraft(orderId)
  const receiptSlots = useMemo(() => (
    detail
      ? mergeWarehousemanReceiptSlots(
          buildWarehousemanReceiptSlots(detail.warehouseReceiptSlots),
          objectId ? receiptDraft.objects[objectId] : null,
        )
      : []
  ), [detail, objectId, receiptDraft.objects])
  const slot = currentSlotKey ? (receiptSlots.find((candidate) => candidate.slotKey === currentSlotKey) ?? null) : null
  const flowMode = routeState?.flowMode ?? 'manual'
  const [stage, setStage] = useState<WarehousemanReceiptSlotStage>('capture')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const currentOrderId = orderId ?? ''
  const currentObjectId = objectId ?? ''
  const fromTab = searchParams.get('fromTab') === 'waiting' ? 'waiting' : 'ready'
  const progressLabel = currentSlotKey ? getWarehousemanReceiptSlotProgress(currentSlotKey) : ''
  const slotLabel = currentSlotKey ? getWarehousemanReceiptSlotLabel(t, currentSlotKey) : ''
  const nextGuidedSlot = currentSlotKey
    ? getNextMissingWarehousemanReceiptSlot(receiptSlots, currentSlotKey)
    : null
  const autoOpenTargetKey = currentObjectId && currentSlotKey
    ? `warehouseman-receipt:${currentObjectId}:${currentSlotKey}`
    : null
  const {
    autoOpenCamera,
    autoOpenRequestKey,
    consumeWorkflowPhotoAutoOpen,
  } = useWorkflowPhotoAutoOpenRequest({
    location,
    navigate,
    targetKey: autoOpenTargetKey,
    enabled: stage === 'capture' && !!slot && !slot.isComplete && !selectedFile,
  })

  useEffect(() => {
    if (orderId && objectId) {
      void refreshObjectDetail(orderId, objectId)
    }
  }, [objectId, orderId, refreshObjectDetail])

  useEffect(() => {
    setSelectedFile(null)
    setSelectedPreviewUrl((current) => {
      revokeFilePreviewUrl(current)
      return ''
    })
    setSaveError(null)

    if (!slot) {
      return
    }

    setStage(slot.isComplete ? 'preview' : 'capture')
  }, [objectId, orderId, slot])

  useEffect(() => {
    return () => {
      revokeFilePreviewUrl(selectedPreviewUrl)
    }
  }, [selectedPreviewUrl])

  usePwaBackGuard({
    enabled: Boolean(selectedFile),
    message: t('workflow.camera.leavePhotoDraft'),
    onConfirm: () => {
      setSelectedFile(null)
      setSelectedPreviewUrl((current) => {
        revokeFilePreviewUrl(current)
        return ''
      })
      setSaveError(null)
      setStage('capture')
    },
  })

  if (!orderId || !objectId || !currentSlotKey) {
    return <Navigate to="/tasks" replace />
  }

  const objectPath = `${buildWarehousemanObjectPath(currentOrderId, currentObjectId)}?fromTab=${fromTab}`
  const showLoading = !detail && (!isHydrated || syncState === 'preparing' || syncState === 'reconnecting')

  function buildReceiptSlotRoutePath(slot: WarehousemanReceiptSlotKey): string {
    return `${buildWarehousemanReceiptSlotPath(currentOrderId, currentObjectId, slot)}?fromTab=${fromTab}`
  }

  if (showLoading) {
    return (
      <PwaPhotoStepLayout testId="pwa-warehouseman-receipt-slot-page" contentMaxWidth="xl">
        <Card className="animate-pulse space-y-4 bg-surface">
          <div className="h-6 w-48 rounded bg-surface-2" />
          <div className="h-40 rounded bg-surface-2" />
        </Card>
      </PwaPhotoStepLayout>
    )
  }

  if (!detail || !slot) {
    return <Navigate to={objectPath} replace />
  }

  if (detail.warehouseReceiptGate.status !== 'ready' && !slot.isComplete) {
    return (
      <PwaPhotoStepLayout testId="pwa-warehouseman-receipt-slot-page" contentMaxWidth="xl">
        <Card testId="pwa-warehouseman-receipt-slot-blocked" className="flex items-start gap-3 border-warning-border bg-warning-surface">
          <LockKeyhole className="mt-0.5 h-5 w-5 text-warning-ink" />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-ink">{t('warehousemanTasks.object.editor.blockedTitle')}</h1>
            <p className="text-sm text-muted">{t('warehousemanTasks.object.editor.blockedBody')}</p>
          </div>
        </Card>
      </PwaPhotoStepLayout>
    )
  }

  const cameraPrompt = {
    progressLabel,
    primaryLabel: slotLabel,
    contextLabel: detail.name,
    accessibleDescription: `${progressLabel} ${slotLabel}`,
  }

  function handleSelectedFile(file: File) {
    setSelectedPreviewUrl((current) => {
      revokeFilePreviewUrl(current)
      return createFilePreviewUrl(file)
    })
    setSelectedFile(file)
    setSaveError(null)
    setStage('review')
  }

  async function handleConfirm() {
    if (!selectedFile || !session || !currentSlotKey) {
      return
    }

    setIsSaving(true)
    try {
      const result = await saveSlot(currentObjectId, currentSlotKey, selectedFile)
      if (result === 'error') {
        setSaveError(t('warehousemanTasks.object.editor.uploadError'))
        return
      }

      setSaveError(null)
      // 'synced' lands immediately; 'queued' is buffered offline and shown as locally complete.
      // Either way the slot is captured, so advance the flow as usual.
      if (result === 'synced') {
        await refreshObjectDetail(currentOrderId, currentObjectId)
      }

      if (flowMode === 'guided' && nextGuidedSlot) {
        navigate(buildReceiptSlotRoutePath(nextGuidedSlot.slotKey), {
          state: withWorkflowPhotoAutoOpen({
            flowMode: 'guided' satisfies WarehousemanReceiptSlotFlowMode,
          }),
        })
        return
      }

      navigate(objectPath)
    } catch {
      setSaveError(t('warehousemanTasks.object.editor.uploadError'))
    } finally {
      setIsSaving(false)
    }
  }

  function resetToCapture() {
    setSelectedFile(null)
    setSelectedPreviewUrl((current) => {
      revokeFilePreviewUrl(current)
      return ''
    })
    setSaveError(null)
    setStage('capture')
  }

  if (stage === 'capture') {
    return (
      <PwaPhotoStepLayout testId="pwa-warehouseman-receipt-slot-page" tone="camera" contentMaxWidth="xl">
        <WorkflowPhotoCaptureStage
          badge={<Camera className="h-8 w-8 text-white" />}
          title={t('warehousemanTasks.object.editor.captureTitle').replace('{slot}', slotLabel)}
          body={`${t('warehousemanTasks.object.editor.progressLabel')} ${progressLabel}. ${t('warehousemanTasks.object.editor.captureBody')}`}
          triggerLabel={t('warehousemanTasks.object.editor.openCamera')}
          onFileSelected={handleSelectedFile}
          testId="pwa-warehouseman-receipt-slot-capture-card"
          triggerTestId="pwa-warehouseman-receipt-slot-capture-trigger"
          fileInputTestId="pwa-warehouseman-receipt-slot-file-input"
          cameraPrompt={cameraPrompt}
          autoOpenCamera={autoOpenCamera}
          autoOpenRequestKey={autoOpenRequestKey}
          onAutoOpenConsumed={consumeWorkflowPhotoAutoOpen}
          onAutoOpenCancelled={() => navigate(objectPath, { replace: true })}
        />
      </PwaPhotoStepLayout>
    )
  }

  if (stage === 'preview') {
    return (
      <PwaPhotoStepLayout testId="pwa-warehouseman-receipt-slot-page" contentMaxWidth="xl">
        <Card className="overflow-hidden p-0">
          <WarehousemanAuthenticatedPreviewImage
            testId="pwa-warehouseman-receipt-slot-saved-preview"
            previewUrl={slot.previewUrl}
            alt={slotLabel}
            className="h-72 w-full object-cover"
            placeholderClassName="flex h-72 items-center justify-center bg-surface text-muted"
          />
        </Card>
        <Card testId="pwa-warehouseman-receipt-slot-preview-page" className="space-y-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              <ImagePlus className="h-4 w-4" />
              {progressLabel}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {t('warehousemanTasks.object.editor.previewTitle').replace('{slot}', slotLabel)}
            </h1>
            <p className="text-sm leading-6 text-muted">
              {t('warehousemanTasks.object.editor.previewBody')}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <WorkflowPhotoCaptureButton
              testId="pwa-warehouseman-receipt-slot-replace"
              fileInputTestId="pwa-warehouseman-receipt-slot-file-input"
              onFileSelected={handleSelectedFile}
              cameraPrompt={cameraPrompt}
              leftIcon={<Camera className="h-4 w-4" />}
            >
              {t('warehousemanTasks.object.editor.replacePhoto')}
            </WorkflowPhotoCaptureButton>
          </div>
        </Card>
      </PwaPhotoStepLayout>
    )
  }

  return (
    <PwaPhotoStepLayout
      testId="pwa-warehouseman-receipt-slot-page"
      contentMaxWidth="xl"
      cancelAction={(
        <Button variant="secondary" leftIcon={<X className="h-4 w-4" />} onClick={resetToCapture}>
          {t('workflow.camera.cancelPhoto')}
        </Button>
      )}
    >
      <WorkflowPhotoReviewStage
        testId="pwa-warehouseman-receipt-slot-review-page"
        badge={(
          <>
            <ImagePlus className="h-4 w-4" />
            {progressLabel}
          </>
        )}
        title={t('warehousemanTasks.object.editor.reviewTitle').replace('{slot}', slotLabel)}
        body={t('warehousemanTasks.object.editor.reviewBody')}
        previewSrc={selectedPreviewUrl}
        previewAlt={slotLabel}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        previewTestId="pwa-warehouseman-receipt-slot-review-preview"
        primaryAction={(
          <Button
            testId="pwa-warehouseman-receipt-slot-confirm"
            leftIcon={<Check className="h-4 w-4" />}
            loading={isSaving}
            onClick={() => void handleConfirm()}
          >
            {flowMode === 'guided' && nextGuidedSlot
              ? t('warehousemanTasks.object.editor.saveAndNext')
              : flowMode === 'guided'
                ? t('warehousemanTasks.object.editor.saveAndSummary')
                : slot.isComplete
                  ? t('warehousemanTasks.object.editor.saveChange')
                  : t('warehousemanTasks.object.editor.savePhoto')}
          </Button>
        )}
        secondaryAction={(
          <WorkflowPhotoCaptureButton
            testId="pwa-warehouseman-receipt-slot-retake"
            variant="secondary"
            fileInputTestId="pwa-warehouseman-receipt-slot-file-input"
            onFileSelected={handleSelectedFile}
            cameraPrompt={cameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {t('warehousemanTasks.object.editor.retake')}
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
