import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, type ButtonProps } from '@remodul/ui-web'
import { WorkflowCameraCapture } from './WorkflowCameraCapture'
import type { WorkflowCameraPrompt } from './workflowCameraPrompt'
import { WorkflowPhotoInput } from './WorkflowPhotoInput'

export function WorkflowPhotoCaptureButton({
  children,
  fileInputTestId,
  onFileSelected,
  cameraPrompt,
  cameraTestId,
  autoOpen = false,
  autoOpenRequestKey,
  onAutoOpenConsumed,
  onAutoOpenCancelled,
  disabled,
  loading,
  type = 'button',
  ...buttonProps
}: Omit<ButtonProps, 'children' | 'onClick'> & {
  children: ReactNode
  fileInputTestId: string
  onFileSelected: (file: File) => void | Promise<void>
  cameraPrompt: WorkflowCameraPrompt
  cameraTestId?: string
  autoOpen?: boolean
  autoOpenRequestKey?: string
  onAutoOpenConsumed?: () => void
  onAutoOpenCancelled?: () => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const consumedAutoOpenRequestKeys = useRef<Set<string>>(new Set())
  const pendingAutoOpenConsumed = useRef<(() => void) | null>(null)
  const cameraOpenSourceRef = useRef<'auto' | 'manual' | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)

  useEffect(() => {
    if (!autoOpen || disabled || loading) {
      return
    }

    const requestKey = autoOpenRequestKey ?? '__initial__'
    if (consumedAutoOpenRequestKeys.current.has(requestKey)) {
      return
    }

    let disposed = false
    queueMicrotask(() => {
      if (disposed || consumedAutoOpenRequestKeys.current.has(requestKey)) {
        return
      }

      consumedAutoOpenRequestKeys.current.add(requestKey)
      pendingAutoOpenConsumed.current = onAutoOpenConsumed ?? null
      cameraOpenSourceRef.current = 'auto'
      setCameraOpen(true)
    })

    return () => {
      disposed = true
    }
  }, [autoOpen, autoOpenRequestKey, disabled, loading, onAutoOpenConsumed])

  function consumePendingAutoOpen() {
    const consume = pendingAutoOpenConsumed.current
    pendingAutoOpenConsumed.current = null
    consume?.()
  }

  async function handleSelectedFile(file: File) {
    setCameraOpen(false)
    cameraOpenSourceRef.current = null
    consumePendingAutoOpen()
    await onFileSelected(file)
  }

  function handleCloseCamera() {
    const wasAutoOpen = cameraOpenSourceRef.current === 'auto'
    setCameraOpen(false)
    cameraOpenSourceRef.current = null
    consumePendingAutoOpen()
    if (wasAutoOpen) {
      onAutoOpenCancelled?.()
    }
  }

  function handleFallbackRequested() {
    inputRef.current?.click()
  }

  return (
    <>
      <Button
        {...buttonProps}
        type={type}
        disabled={disabled}
        loading={loading}
        onClick={() => {
          cameraOpenSourceRef.current = 'manual'
          pendingAutoOpenConsumed.current = null
          setCameraOpen(true)
        }}
      >
        {children}
      </Button>
      <WorkflowPhotoInput
        inputRef={inputRef}
        testId={fileInputTestId}
        disabled={disabled || loading}
        onFileSelected={handleSelectedFile}
      />
      <WorkflowCameraCapture
        open={cameraOpen}
        cameraPrompt={cameraPrompt}
        onClose={handleCloseCamera}
        onCaptured={handleSelectedFile}
        onFallbackRequested={handleFallbackRequested}
        testId={cameraTestId}
      />
    </>
  )
}
