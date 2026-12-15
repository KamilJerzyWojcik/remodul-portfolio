import type { ReactNode } from 'react'
import { Card } from '@remodul/ui-web'
import { Camera } from 'lucide-react'
import { WorkflowPhotoCaptureButton } from './WorkflowPhotoCaptureButton'
import type { WorkflowCameraPrompt } from './workflowCameraPrompt'

export function WorkflowPhotoCaptureStage({
  badge,
  title,
  body,
  triggerLabel,
  onFileSelected,
  testId,
  triggerTestId,
  fileInputTestId,
  cameraPrompt,
  autoOpenCamera = false,
  autoOpenRequestKey,
  onAutoOpenConsumed,
  onAutoOpenCancelled,
}: {
  badge: ReactNode
  title: string
  body: string
  triggerLabel: string
  onFileSelected: (file: File) => void | Promise<void>
  testId: string
  triggerTestId: string
  fileInputTestId: string
  cameraPrompt?: WorkflowCameraPrompt
  autoOpenCamera?: boolean
  autoOpenRequestKey?: string
  onAutoOpenConsumed?: () => void
  onAutoOpenCancelled?: () => void
}) {
  const resolvedCameraPrompt = cameraPrompt ?? {
    primaryLabel: title,
    accessibleDescription: title,
  }

  return (
    <Card testId={testId} className="space-y-4 border border-white/10 bg-white/5 text-center text-white">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
        {badge}
      </div>
      <div className="space-y-2">
        <p className="text-lg font-semibold">{title}</p>
        <p className="text-sm leading-6 text-white/70">{body}</p>
      </div>
      <WorkflowPhotoCaptureButton
        testId={triggerTestId}
        fileInputTestId={fileInputTestId}
        onFileSelected={onFileSelected}
        cameraPrompt={resolvedCameraPrompt}
        autoOpen={autoOpenCamera}
        autoOpenRequestKey={autoOpenRequestKey}
        onAutoOpenConsumed={onAutoOpenConsumed}
        onAutoOpenCancelled={onAutoOpenCancelled}
        className="min-h-16 rounded-[1.6rem] text-base font-semibold"
        leftIcon={<Camera className="h-5 w-5" />}
      >
        {triggerLabel}
      </WorkflowPhotoCaptureButton>
    </Card>
  )
}

export function WorkflowPhotoReviewStage({
  testId,
  badge,
  title,
  body,
  previewSrc,
  previewAlt,
  previewFallback,
  previewTestId,
  primaryAction,
  secondaryAction,
  footerNote,
  children,
}: {
  testId: string
  badge: ReactNode
  title: string
  body: string
  previewSrc: string
  previewAlt: string
  previewFallback: ReactNode
  previewTestId?: string
  primaryAction: ReactNode
  secondaryAction: ReactNode
  footerNote?: ReactNode
  children?: ReactNode
}) {
  return (
    <>
      <Card className="overflow-hidden">
        {previewSrc ? (
          <img data-testid={previewTestId} src={previewSrc} alt={previewAlt} className="h-64 w-full object-cover" />
        ) : (
          <div className="flex h-64 items-center justify-center bg-surface-2">
            {previewFallback}
          </div>
        )}
      </Card>

      <Card testId={testId} className="space-y-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {badge}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="text-sm leading-6 text-muted">{body}</p>
        </div>

        {children}

        <div className="flex flex-col gap-3 sm:flex-row">
          {primaryAction}
          {secondaryAction}
        </div>

        {footerNote}
      </Card>
    </>
  )
}
