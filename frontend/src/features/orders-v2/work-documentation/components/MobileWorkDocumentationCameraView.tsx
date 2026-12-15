import { useRef, useState, useCallback, useEffect } from 'react'
import {
  X,
  Camera,
  RotateCcw,
  Zap,
  ZapOff,
  Check,
  RefreshCw,
  AlertTriangle,
  Grid3X3,
} from 'lucide-react'

export interface MobileWorkDocumentationCameraViewProps {
  isOpen: boolean
  onClose: () => void
  onCapture: (file: File) => void
  onAccept: (file: File) => void
  slotLabel?: string
  captureHint?: string
}

type CameraState = 'initializing' | 'ready' | 'captured' | 'error'

export function MobileWorkDocumentationCameraView({
  isOpen,
  onClose,
  onCapture,
  onAccept,
  slotLabel,
  captureHint,
}: MobileWorkDocumentationCameraViewProps) {
  if (!isOpen) {
    return null
  }

  return (
    <MobileWorkDocumentationCameraSession
      onClose={onClose}
      onCapture={onCapture}
      onAccept={onAccept}
      slotLabel={slotLabel}
      captureHint={captureHint}
    />
  )
}

interface MobileWorkDocumentationCameraSessionProps {
  onClose: () => void
  onCapture: (file: File) => void
  onAccept: (file: File) => void
  slotLabel?: string
  captureHint?: string
}

function MobileWorkDocumentationCameraSession({
  onClose,
  onCapture,
  onAccept,
  slotLabel,
  captureHint,
}: MobileWorkDocumentationCameraSessionProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [cameraState, setCameraState] = useState<CameraState>('initializing')
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [capturedFile, setCapturedFile] = useState<File | null>(null)
  const [flashEnabled, setFlashEnabled] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [error, setError] = useState<string | null>(null)

  const resetCaptureState = useCallback(() => {
    setCapturedImage((currentImage) => {
      if (currentImage) {
        URL.revokeObjectURL(currentImage)
      }
      return null
    })
    setCapturedFile(null)
  }, [])

  // Stop camera
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    resetCaptureState()
    setCameraState('initializing')
    setError(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })

      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCameraState('ready')
      }
    } catch (err) {
      console.error('Camera error:', err)
      setError('Nie mozna uzyskac dostepu do kamery')
      setCameraState('error')
    }
  }, [facingMode, resetCaptureState, stopCamera])

  // Initialize camera when opened
  useEffect(() => {
    queueMicrotask(() => {
      void startCamera()
    })

    return () => {
      stopCamera()
    }
  }, [facingMode, startCamera, stopCamera])

  // Capture photo
  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || cameraState !== 'ready') return

    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    if (!ctx) return

    // Set canvas size to video size
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    // Draw video frame to canvas
    ctx.drawImage(video, 0, 0)

    // Flash effect
    if (flashEnabled) {
      // The flash effect would be handled by CSS animation
    }

    // Convert to blob
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })
          const imageUrl = URL.createObjectURL(blob)

          setCapturedImage(imageUrl)
          setCapturedFile(file)
          setCameraState('captured')
          onCapture(file)
        }
      },
      'image/jpeg',
      0.9
    )
  }, [cameraState, flashEnabled, onCapture])

  // Retake photo
  const retakePhoto = useCallback(() => {
    resetCaptureState()
    setCameraState('ready')
  }, [resetCaptureState])

  const handleClose = useCallback(() => {
    stopCamera()
    resetCaptureState()
    setError(null)
    setCameraState('initializing')
    onClose()
  }, [onClose, resetCaptureState, stopCamera])

  // Accept photo
  const acceptPhoto = useCallback(() => {
    if (capturedFile) {
      onAccept(capturedFile)
      handleClose()
    }
  }, [capturedFile, handleClose, onAccept])

  // Switch camera
  const switchCamera = useCallback(() => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
  }, [])

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Hidden canvas for capture */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Camera view or captured image */}
      <div className="relative h-full w-full">
        {cameraState === 'captured' && capturedImage ? (
          <img
            src={capturedImage}
            alt="Captured"
            className="h-full w-full object-contain"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
        )}

        {/* Grid overlay */}
        {showGrid && cameraState === 'ready' && (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="border border-white/20" />
            ))}
          </div>
        )}

        {/* Slot label */}
        {slotLabel && cameraState === 'ready' && (
          <div className="absolute left-4 right-4 top-20 text-center">
            <span className="inline-block rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white">
              {slotLabel}
            </span>
          </div>
        )}

        {/* Capture hint */}
        {captureHint && cameraState === 'ready' && (
          <div className="absolute bottom-32 left-4 right-4 text-center">
            <span className="inline-block rounded-lg bg-black/60 px-3 py-1.5 text-xs text-white/80">
              {captureHint}
            </span>
          </div>
        )}

        {/* Error state */}
        {cameraState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 px-6">
            <AlertTriangle className="h-16 w-16 text-amber-500" />
            <p className="mt-4 text-center text-lg font-semibold text-white">{error}</p>
            <button
              type="button"
              onClick={() => {
                void startCamera()
              }}
              className="mt-6 rounded-full bg-white/20 px-6 py-3 text-sm font-semibold text-white"
            >
              Sprobuj ponownie
            </button>
          </div>
        )}

        {/* Loading state */}
        {cameraState === 'initializing' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-white" />
          </div>
        )}

        {/* Top controls */}
        <div className="absolute left-0 right-0 top-0 flex items-center justify-between p-4 safe-area-top">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Zamknij aparat"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white active:bg-black/70"
            >
              <X className="h-6 w-6" />
          </button>

          {cameraState === 'ready' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGrid(!showGrid)}
                aria-label={showGrid ? 'Ukryj siatke kadrowania' : 'Pokaz siatke kadrowania'}
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  showGrid ? 'bg-white/30' : 'bg-black/50'
                }`}
              >
                <Grid3X3 className="h-5 w-5 text-white" />
              </button>
              <button
                type="button"
                onClick={() => setFlashEnabled(!flashEnabled)}
                aria-label={flashEnabled ? 'Wylacz lampe blyskowa' : 'Wlacz lampe blyskowa'}
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  flashEnabled ? 'bg-amber-500' : 'bg-black/50'
                }`}
              >
                {flashEnabled ? (
                  <Zap className="h-5 w-5 text-white" />
                ) : (
                  <ZapOff className="h-5 w-5 text-white" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Bottom controls */}
        <div
          className="absolute bottom-0 left-0 right-0 flex items-center justify-center gap-8 bg-gradient-to-t from-black/80 to-transparent pb-8 pt-16 safe-area-bottom"
        >
          {cameraState === 'ready' && (
            <>
              <button
                type="button"
                onClick={switchCamera}
                aria-label="Przelacz kamere"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-white active:bg-white/30"
              >
                <RotateCcw className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={capturePhoto}
                aria-label="Zrob zdjecie"
                className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/20 active:bg-white/40"
              >
                <Camera className="h-8 w-8 text-white" />
              </button>

              <div className="h-14 w-14" /> {/* Spacer */}
            </>
          )}

          {cameraState === 'captured' && (
            <>
              <button
                type="button"
                onClick={retakePhoto}
                aria-label="Powtorz zdjecie"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-white active:bg-white/30"
              >
                <RefreshCw className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={acceptPhoto}
                aria-label="Akceptuj zdjecie"
                className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 active:bg-emerald-600"
              >
                <Check className="h-10 w-10 text-white" />
              </button>

              <div className="h-14 w-14" /> {/* Spacer */}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
