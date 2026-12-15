import { useCallback, useEffect, useRef, useState } from 'react'

export type PwaCameraError =
  | 'unsupported'
  | 'permission-denied'
  | 'overconstrained'
  | 'not-readable'
  | 'empty-frame'
  | 'capture-failed'
  | 'unknown'

export type PwaCameraState =
  | { status: 'idle' }
  | { status: 'starting' }
  | { status: 'ready'; stream: MediaStream }
  | { status: 'error'; error: PwaCameraError }

export const PWA_CAMERA_PRIMARY_CONSTRAINTS = {
  audio: false,
  video: {
    facingMode: {
      ideal: 'environment',
    },
  },
} satisfies MediaStreamConstraints

export const PWA_CAMERA_FALLBACK_CONSTRAINTS = {
  audio: false,
  video: true,
} satisfies MediaStreamConstraints

export class PwaCameraFrameError extends Error {
  readonly kind: PwaCameraError

  constructor(kind: PwaCameraError, message: string) {
    super(message)
    this.name = 'PwaCameraFrameError'
    this.kind = kind
  }
}

function getMediaDevices() {
  if (typeof navigator === 'undefined') {
    return null
  }

  return typeof navigator.mediaDevices?.getUserMedia === 'function' ? navigator.mediaDevices : null
}

export function stopPwaCameraStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => track.stop())
}

export function mapPwaCameraError(error: unknown): PwaCameraError {
  if (error instanceof PwaCameraFrameError) {
    return error.kind
  }

  const name = error instanceof DOMException
    ? error.name
    : (typeof error === 'object' && error && 'name' in error ? String((error as { name: unknown }).name) : '')

  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'permission-denied'
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'overconstrained'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'not-readable'
    default:
      return 'unknown'
  }
}

function shouldRetryWithFallback(error: PwaCameraError) {
  return error === 'overconstrained' || error === 'not-readable' || error === 'unknown'
}

function buildCaptureFileName() {
  return `pwa-camera-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`
}

export async function capturePwaCameraFrame(
  video: HTMLVideoElement,
  fileName = buildCaptureFileName(),
) {
  const width = video.videoWidth
  const height = video.videoHeight

  if (!width || !height) {
    throw new PwaCameraFrameError('empty-frame', 'Camera preview is empty.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d')
  if (!context) {
    throw new PwaCameraFrameError('capture-failed', 'Canvas context is unavailable.')
  }

  context.drawImage(video, 0, 0, width, height)

  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new PwaCameraFrameError('capture-failed', 'Camera frame could not be encoded.'))
        return
      }

      resolve(new File([blob], fileName, { type: blob.type || 'image/jpeg' }))
    }, 'image/jpeg', 0.92)
  })
}

export function usePwaCamera() {
  const [state, setState] = useState<PwaCameraState>({ status: 'idle' })
  const streamRef = useRef<MediaStream | null>(null)
  const requestIdRef = useRef(0)

  const stopActiveStream = useCallback(() => {
    stopPwaCameraStream(streamRef.current)
    streamRef.current = null
  }, [])

  const stop = useCallback(() => {
    requestIdRef.current += 1
    stopActiveStream()
    setState({ status: 'idle' })
  }, [stopActiveStream])

  const start = useCallback(async () => {
    const mediaDevices = getMediaDevices()
    requestIdRef.current += 1
    const requestId = requestIdRef.current
    stopActiveStream()

    if (!mediaDevices) {
      setState({ status: 'error', error: 'unsupported' })
      return null
    }

    setState({ status: 'starting' })

    try {
      const stream = await mediaDevices.getUserMedia(PWA_CAMERA_PRIMARY_CONSTRAINTS)
      if (requestIdRef.current !== requestId) {
        stopPwaCameraStream(stream)
        return null
      }

      streamRef.current = stream
      setState({ status: 'ready', stream })
      return stream
    } catch (primaryError) {
      const primaryKind = mapPwaCameraError(primaryError)
      if (!shouldRetryWithFallback(primaryKind)) {
        if (requestIdRef.current === requestId) {
          setState({ status: 'error', error: primaryKind })
        }
        return null
      }

      try {
        const fallbackStream = await mediaDevices.getUserMedia(PWA_CAMERA_FALLBACK_CONSTRAINTS)
        if (requestIdRef.current !== requestId) {
          stopPwaCameraStream(fallbackStream)
          return null
        }

        streamRef.current = fallbackStream
        setState({ status: 'ready', stream: fallbackStream })
        return fallbackStream
      } catch (fallbackError) {
        if (requestIdRef.current === requestId) {
          setState({ status: 'error', error: mapPwaCameraError(fallbackError) })
        }
        return null
      }
    }
  }, [stopActiveStream])

  useEffect(() => () => {
    requestIdRef.current += 1
    stopActiveStream()
  }, [stopActiveStream])

  return {
    state,
    start,
    stop,
  }
}
