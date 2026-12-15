import { useEffect, useRef, useState } from 'react'
import { Callout } from '@remodul/ui-web'
import { Camera, ImagePlus, X } from 'lucide-react'
import { useI18n, type TFunction } from '../../i18n/I18nProvider'
import { formatPwaCameraPrompt, type PwaCameraPrompt } from './pwaCameraPrompt'
import {
  capturePwaCameraFrame,
  mapPwaCameraError,
  usePwaCamera,
  type PwaCameraError,
} from './usePwaCamera'

function resolveFallbackBody(error: PwaCameraError | null, t: TFunction) {
  if (error === 'permission-denied') {
    return t('workflow.camera.permissionDeniedBody')
  }

  if (error === 'empty-frame') {
    return t('workflow.camera.emptyFrameBody')
  }

  return t('workflow.camera.fallbackBody')
}

const FIELD_CAMERA_SURFACE_CLASS = 'bg-[#05070b] text-white'
const FIELD_CAMERA_DIALOG_CLASS = `fixed inset-0 z-[80] overflow-hidden ${FIELD_CAMERA_SURFACE_CLASS}`
const FIELD_CAMERA_VIEWPORT_CLASS = 'absolute inset-0 bg-[#05070b]'
const FIELD_CAMERA_PROMPT_CLASS =
  'max-w-full rounded-full bg-[#05070b]/78 px-4 py-2 text-center shadow-[0_1px_12px_rgba(0,0,0,0.32)] backdrop-blur-md'
const FIELD_CAMERA_CANCEL_CLASS =
  'ui-focus-ring absolute right-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-20 flex h-12 w-12 items-center justify-center rounded-full bg-[#05070b]/72 text-white shadow-[0_1px_12px_rgba(0,0,0,0.28)] backdrop-blur-md transition hover:bg-[#05070b]/88 disabled:opacity-50'
const FIELD_CAMERA_FOOTER_CLASS =
  'absolute inset-x-0 bottom-0 z-10 flex justify-center px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-8'
const FIELD_CAMERA_FALLBACK_CLASS =
  'ui-focus-ring inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink shadow-[0_4px_20px_rgba(0,0,0,0.28)] transition hover:bg-white/92'
const FIELD_CAMERA_SHUTTER_CLASS =
  'ui-focus-ring flex h-20 w-20 items-center justify-center rounded-full border-[5px] border-white bg-white/16 p-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.34)] transition active:scale-95 disabled:opacity-45'

export function PwaCameraCapture({
  open,
  cameraPrompt,
  onClose,
  onCaptured,
  onFallbackRequested,
  testId = 'pwa-workflow-camera-capture',
}: {
  open: boolean
  cameraPrompt: PwaCameraPrompt
  onClose: () => void
  onCaptured: (file: File) => void | Promise<void>
  onFallbackRequested: () => void
  testId?: string
}) {
  const { t } = useI18n()
  const { state, start, stop } = usePwaCamera()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [captureError, setCaptureError] = useState<PwaCameraError | null>(null)
  const [isCapturing, setIsCapturing] = useState(false)

  useEffect(() => {
    if (!open) {
      return undefined
    }

    setCaptureError(null)
    void start()

    return () => {
      stop()
    }
  }, [open, start, stop])

  useEffect(() => {
    if (state.status !== 'ready' || !videoRef.current) {
      return
    }

    videoRef.current.srcObject = state.stream
    const playResult = videoRef.current.play?.()
    if (playResult && typeof playResult.catch === 'function') {
      void playResult.catch(() => undefined)
    }
  }, [state])

  if (!open) {
    return null
  }

  const cameraError = state.status === 'error' ? state.error : captureError
  const hasFallback = Boolean(cameraError)
  const promptLabel = formatPwaCameraPrompt(cameraPrompt)
  const shutterLabel = `${t('workflow.camera.capture')}: ${promptLabel}`

  async function handleCapture() {
    if (!videoRef.current) {
      setCaptureError('capture-failed')
      return
    }

    setIsCapturing(true)
    setCaptureError(null)
    let file: File
    try {
      file = await capturePwaCameraFrame(videoRef.current)
    } catch (error) {
      setCaptureError(mapPwaCameraError(error))
      setIsCapturing(false)
      return
    }

    stop()
    setIsCapturing(false)
    try {
      await onCaptured(file)
    } finally {
      setIsCapturing(false)
    }
  }

  function handleCancel() {
    stop()
    onClose()
  }

  function handleFallback() {
    if (cameraError) {
      setCaptureError(cameraError)
    }
    stop()
    onFallbackRequested()
  }

  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={promptLabel}
      className={FIELD_CAMERA_DIALOG_CLASS}
    >
      <div data-testid="pwa-workflow-camera-viewport" className={FIELD_CAMERA_VIEWPORT_CLASS}>
        {state.status === 'ready' && !hasFallback ? (
          <video
            ref={videoRef}
            data-testid="pwa-workflow-camera-video"
            className="h-full w-full object-cover"
            autoPlay
            muted
            playsInline
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
              <Camera className="h-8 w-8" />
            </div>
            {hasFallback ? (
              <Callout
                role="alert"
                tone="warning"
                className="max-w-sm border-white/20 bg-white/10 text-left text-white"
                testId="pwa-workflow-camera-fallback-message"
              >
                <p className="font-semibold">{t('workflow.camera.fallbackTitle')}</p>
                <p className="mt-1 text-sm leading-6">{resolveFallbackBody(cameraError, t)}</p>
              </Callout>
            ) : (
              <p className="text-sm text-white/70">{t('workflow.camera.starting')}</p>
            )}
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute left-4 right-20 top-0 z-10 flex justify-center pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div
          data-testid="pwa-workflow-camera-prompt"
          className={FIELD_CAMERA_PROMPT_CLASS}
        >
          {cameraPrompt.contextLabel ? (
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/62">
              {cameraPrompt.contextLabel}
            </p>
          ) : null}
          <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 text-base font-semibold leading-tight text-white">
            {cameraPrompt.progressLabel ? (
              <span className="shrink-0 rounded-full bg-white/18 px-2 py-0.5 text-sm">
                {cameraPrompt.progressLabel}
              </span>
            ) : null}
            <span className="min-w-0 break-words text-center">{cameraPrompt.primaryLabel}</span>
          </div>
        </div>
      </div>

      <button
        data-testid="pwa-workflow-camera-cancel"
        type="button"
        className={FIELD_CAMERA_CANCEL_CLASS}
        aria-label={t('workflow.camera.cancel')}
        onClick={handleCancel}
      >
        <X className="h-6 w-6" />
      </button>

      <footer className={FIELD_CAMERA_FOOTER_CLASS}>
        {hasFallback ? (
          <button
            data-testid="pwa-workflow-camera-fallback"
            type="button"
            className={FIELD_CAMERA_FALLBACK_CLASS}
            aria-label={`${t('workflow.camera.fallbackAction')}: ${promptLabel}`}
            onClick={handleFallback}
          >
            <ImagePlus className="h-5 w-5" />
            {t('workflow.camera.fallbackAction')}
          </button>
        ) : (
          <button
            data-testid="pwa-workflow-camera-shutter"
            type="button"
            className={FIELD_CAMERA_SHUTTER_CLASS}
            aria-label={shutterLabel}
            aria-busy={isCapturing}
            disabled={state.status !== 'ready' || isCapturing}
            onClick={handleCapture}
          >
            <span className="block h-full w-full rounded-full bg-white" />
            <span className="sr-only">{shutterLabel}</span>
          </button>
        )}
      </footer>
    </div>
  )
}
