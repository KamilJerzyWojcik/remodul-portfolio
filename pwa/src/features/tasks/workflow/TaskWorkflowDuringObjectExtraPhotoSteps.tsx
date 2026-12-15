import { Button, Callout } from '@remodul/ui-web'
import { Camera, Check, ImagePlus, X } from 'lucide-react'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaPhotoStepLayout } from '../../../shared/ui/PwaMobileLayout'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import {
  WorkflowPhotoCaptureStage,
  WorkflowPhotoReviewStage,
} from './WorkflowPhotoStage'
import { buildExtraPhotoCameraPrompt } from './workflowCameraPrompt'
import type { DuringObjectExtraPhotoVm } from './duringWorkflowTypes'

export function DuringObjectExtraCaptureStep({
  autoOpenCamera,
  cameraPrompt,
  onAutoOpenCancelled,
  onCancel,
  onFileSelected,
}: {
  autoOpenCamera: boolean
  cameraPrompt: ReturnType<typeof buildExtraPhotoCameraPrompt>
  onAutoOpenCancelled: () => void
  onCancel: () => void
  onFileSelected: (file: File) => void
}) {
  const { t } = useI18n()

  return (
    <PwaPhotoStepLayout
      testId="pwa-during-object-page"
      tone="camera"
      contentMaxWidth="xl"
      cancelAction={(
        <Button variant="secondary" leftIcon={<X className="h-4 w-4" />} onClick={onCancel}>
          {t('workflow.camera.cancelPhoto')}
        </Button>
      )}
    >
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title={t('workflow.during.object.extraCaptureTitle')}
        body={t('workflow.during.object.extraCaptureBody')}
        triggerLabel={t('workflow.during.shot.openCamera')}
        onFileSelected={onFileSelected}
        testId="pwa-during-object-extra-capture-card"
        triggerTestId="pwa-during-object-extra-capture-trigger"
        fileInputTestId="pwa-during-object-extra-file-input"
        cameraPrompt={cameraPrompt}
        autoOpenCamera={autoOpenCamera}
        onAutoOpenCancelled={onAutoOpenCancelled}
      />
    </PwaPhotoStepLayout>
  )
}

export function DuringObjectExtraPreviewStep({
  detailName,
  photo,
  onBack,
  onFileSelected,
}: {
  detailName: string
  photo: DuringObjectExtraPhotoVm
  onBack: () => void
  onFileSelected: (file: File) => void
}) {
  const { t } = useI18n()
  const extraPreviewCameraPrompt = buildExtraPhotoCameraPrompt(photo.label, detailName)

  return (
    <PwaPhotoStepLayout testId="pwa-during-object-page" contentMaxWidth="xl">
      <WorkflowPhotoReviewStage
        testId="pwa-during-object-extra-preview-page"
        badge={(
          <>
            <ImagePlus className="h-4 w-4" />
            {t('workflow.during.object.extraBadge')}
          </>
        )}
        title={photo.label}
        body={t('workflow.during.object.extraPreviewBody')}
        previewSrc={photo.previewUrl ?? ''}
        previewAlt={photo.label}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        primaryAction={photo.canReplace ? (
          <WorkflowPhotoCaptureButton
            testId="pwa-during-object-extra-replace"
            fileInputTestId="pwa-during-object-extra-file-input"
            onFileSelected={onFileSelected}
            cameraPrompt={extraPreviewCameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {t('workflow.during.shot.replace')}
          </WorkflowPhotoCaptureButton>
        ) : null}
        secondaryAction={(
          <Button
            testId="pwa-during-object-extra-back"
            variant="secondary"
            onClick={onBack}
          >
            {t('workflow.during.shot.backToObject')}
          </Button>
        )}
      />
    </PwaPhotoStepLayout>
  )
}

export function DuringObjectExtraReviewStep({
  cameraPrompt,
  extraSaveError,
  isSaving,
  onCancel,
  onConfirm,
  onFileSelected,
  previewUrl,
}: {
  cameraPrompt: ReturnType<typeof buildExtraPhotoCameraPrompt>
  extraSaveError: string | null
  isSaving: boolean
  onCancel: () => void
  onConfirm: () => void
  onFileSelected: (file: File) => void
  previewUrl: string
}) {
  const { t } = useI18n()

  return (
    <PwaPhotoStepLayout
      testId="pwa-during-object-page"
      contentMaxWidth="xl"
      cancelAction={(
        <Button
          variant="secondary"
          leftIcon={<X className="h-4 w-4" />}
          onClick={onCancel}
        >
          {t('workflow.camera.cancelPhoto')}
        </Button>
      )}
    >
      <WorkflowPhotoReviewStage
        testId="pwa-during-object-extra-review-page"
        badge={(
          <>
            <ImagePlus className="h-4 w-4" />
            {t('workflow.during.object.extraBadge')}
          </>
        )}
        title={t('workflow.during.object.extraCaptureTitle')}
        body={t('workflow.during.object.extraReviewBody')}
        previewSrc={previewUrl}
        previewAlt={t('workflow.during.object.extraCaptureTitle')}
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        primaryAction={(
          <Button
            testId="pwa-during-object-extra-confirm"
            leftIcon={<Check className="h-4 w-4" />}
            loading={isSaving}
            onClick={onConfirm}
          >
            {t('workflow.during.shot.confirm')}
          </Button>
        )}
        secondaryAction={(
          <WorkflowPhotoCaptureButton
            testId="pwa-during-object-extra-retake"
            variant="secondary"
            fileInputTestId="pwa-during-object-extra-file-input"
            onFileSelected={onFileSelected}
            cameraPrompt={cameraPrompt}
            leftIcon={<Camera className="h-4 w-4" />}
          >
            {t('workflow.during.shot.retake')}
          </WorkflowPhotoCaptureButton>
        )}
      >
        {extraSaveError ? (
          <Callout tone="danger" role="alert">
            {extraSaveError}
          </Callout>
        ) : null}
      </WorkflowPhotoReviewStage>
    </PwaPhotoStepLayout>
  )
}
