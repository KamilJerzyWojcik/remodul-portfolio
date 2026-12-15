import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  WORKFLOW_CAMERA_FALLBACK_CONSTRAINTS,
  WORKFLOW_CAMERA_PRIMARY_CONSTRAINTS,
  captureWorkflowCameraFrame,
  useWorkflowCamera,
} from './useWorkflowCamera'

type MockTrack = {
  stop: ReturnType<typeof vi.fn>
}

function setMediaDevices(value: { getUserMedia: ReturnType<typeof vi.fn> } | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value,
  })
}

function createStream(trackCount = 1) {
  const tracks = Array.from({ length: trackCount }, () => ({ stop: vi.fn() }))
  const stream = {
    getTracks: () => tracks,
  } as unknown as MediaStream

  return {
    stream,
    tracks: tracks as MockTrack[],
  }
}

describe('useWorkflowCamera', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('reports unsupported when media devices are missing', async () => {
    setMediaDevices(undefined)

    const { result } = renderHook(() => useWorkflowCamera())

    await act(async () => {
      await result.current.start()
    })

    expect(result.current.state).toEqual({
      status: 'error',
      error: 'unsupported',
    })
  })

  test('maps permission denial without retrying the fallback constraints', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(
      new DOMException('Permission denied', 'NotAllowedError'),
    )
    setMediaDevices({ getUserMedia })

    const { result } = renderHook(() => useWorkflowCamera())

    await act(async () => {
      await result.current.start()
    })

    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(getUserMedia).toHaveBeenCalledWith(WORKFLOW_CAMERA_PRIMARY_CONSTRAINTS)
    expect(result.current.state).toEqual({
      status: 'error',
      error: 'permission-denied',
    })
  })

  test('stops every track from an active stream', async () => {
    const { stream, tracks } = createStream(2)
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    setMediaDevices({ getUserMedia })

    const { result } = renderHook(() => useWorkflowCamera())

    await act(async () => {
      await result.current.start()
    })
    expect(result.current.state.status).toBe('ready')

    act(() => {
      result.current.stop()
    })

    expect(tracks[0].stop).toHaveBeenCalledTimes(1)
    expect(tracks[1].stop).toHaveBeenCalledTimes(1)
    expect(result.current.state.status).toBe('idle')
  })

  test('retries with video true when preferred rear camera constraints fail', async () => {
    const { stream } = createStream()
    const getUserMedia = vi.fn()
      .mockRejectedValueOnce(new DOMException('No rear camera', 'OverconstrainedError'))
      .mockResolvedValueOnce(stream)
    setMediaDevices({ getUserMedia })

    const { result } = renderHook(() => useWorkflowCamera())

    await act(async () => {
      await result.current.start()
    })

    expect(getUserMedia).toHaveBeenNthCalledWith(1, WORKFLOW_CAMERA_PRIMARY_CONSTRAINTS)
    expect(getUserMedia).toHaveBeenNthCalledWith(2, WORKFLOW_CAMERA_FALLBACK_CONSTRAINTS)
    expect(result.current.state.status).toBe('ready')
  })

  test('captures the current video frame into a jpeg file', async () => {
    const video = document.createElement('video')
    const context = { drawImage: vi.fn() }
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
      callback(new Blob(['frame'], { type: type ?? 'image/jpeg' }))
    })

    const file = await captureWorkflowCameraFrame(video, 'capture.jpg')

    expect(context.drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 480)
    expect(file).toBeInstanceOf(File)
    expect(file.name).toBe('capture.jpg')
    expect(file.type).toBe('image/jpeg')
  })
})
