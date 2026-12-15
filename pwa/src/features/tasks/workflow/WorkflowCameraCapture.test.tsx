import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { WORKFLOW_CAMERA_PRIMARY_CONSTRAINTS } from './useWorkflowCamera'
import { WorkflowCameraCapture } from './WorkflowCameraCapture'

type MockTrack = {
  stop: ReturnType<typeof vi.fn>
}

function setMediaDevices(value: { getUserMedia: ReturnType<typeof vi.fn> } | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value,
  })
}

function createStream() {
  const tracks = [{ stop: vi.fn() }]
  const stream = {
    getTracks: () => tracks,
  } as unknown as MediaStream

  return {
    stream,
    tracks: tracks as MockTrack[],
  }
}

function mockCanvasCapture() {
  const context = { drawImage: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
    callback(new Blob(['frame'], { type: type ?? 'image/jpeg' }))
  })

  return context
}

function mockVideoPlay() {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
}

function renderCamera(props: Partial<Parameters<typeof WorkflowCameraCapture>[0]> = {}) {
  const defaultProps = {
    open: true,
    cameraPrompt: {
      progressLabel: '1/4',
      primaryLabel: 'Przód',
      contextLabel: 'Skraplacz 4',
      accessibleDescription: '1/4 Przód',
    },
    onClose: vi.fn(),
    onCaptured: vi.fn(),
    onFallbackRequested: vi.fn(),
    testId: 'camera-capture',
  }

  return {
    props: { ...defaultProps, ...props },
    ...render(
      <I18nProvider initialLanguage="pl">
        <WorkflowCameraCapture {...defaultProps} {...props} />
      </I18nProvider>,
    ),
  }
}

describe('WorkflowCameraCapture', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setMediaDevices(undefined)
    document.documentElement.classList.remove('dark')
  })

  test('shows the current photo prompt as the dominant camera context', async () => {
    const { stream } = createStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    setMediaDevices({ getUserMedia })
    mockVideoPlay()

    renderCamera()

    const prompt = await screen.findByTestId('pwa-workflow-camera-prompt')

    expect(prompt).toHaveTextContent('1/4')
    expect(prompt).toHaveTextContent('Przód')
    expect(prompt).toHaveTextContent('Skraplacz 4')
    expect(screen.queryByText('Aparat jest gotowy w trybie terenowym')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-workflow-camera-shutter')).toHaveAccessibleName('Zrób zdjęcie: 1/4 Przód')
  })

  test('starts the preferred rear-camera stream and captures a file', async () => {
    const { stream, tracks } = createStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    const onCaptured = vi.fn()
    setMediaDevices({ getUserMedia })
    mockCanvasCapture()
    mockVideoPlay()

    renderCamera({ onCaptured })

    expect(await screen.findByTestId('pwa-workflow-camera-video')).toBeInTheDocument()
    expect(getUserMedia).toHaveBeenCalledWith(WORKFLOW_CAMERA_PRIMARY_CONSTRAINTS)

    const video = screen.getByTestId('pwa-workflow-camera-video') as HTMLVideoElement
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 })

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-shutter'))

    await waitFor(() => expect(onCaptured).toHaveBeenCalledWith(expect.any(File)))
    expect(tracks[0].stop).toHaveBeenCalledTimes(1)
  })

  test('shows the calm fallback when the browser camera is unavailable', async () => {
    const onFallbackRequested = vi.fn()
    setMediaDevices(undefined)

    renderCamera({ onFallbackRequested })

    expect(await screen.findByTestId('pwa-workflow-camera-prompt')).toHaveTextContent('1/4')
    const fallback = await screen.findByTestId('pwa-workflow-camera-fallback')
    expect(fallback).toBeInTheDocument()
    expect(fallback).toHaveAccessibleName('Zrób lub dodaj zdjęcie: 1/4 Przód')
    expect(screen.getByTestId('pwa-workflow-camera-fallback-message')).toHaveTextContent('Zrób lub dodaj zdjęcie')
    expect(screen.getByText('Nie udało się uruchomić aparatu w aplikacji. Możesz zrobić zdjęcie aparatem systemowym albo wybrać zdjęcie z telefonu.')).toBeInTheDocument()
    expect(screen.queryByText('Nie udało się otworzyć aparatu')).not.toBeInTheDocument()

    fireEvent.click(fallback)

    expect(onFallbackRequested).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('pwa-workflow-camera-fallback')).toBeInTheDocument())
  })

  test('keeps the fullscreen camera surface readable in dark theme', async () => {
    document.documentElement.classList.add('dark')
    setMediaDevices(undefined)

    renderCamera()

    const dialog = await screen.findByTestId('camera-capture')
    const viewport = screen.getByTestId('pwa-workflow-camera-viewport')
    const fallback = await screen.findByTestId('pwa-workflow-camera-fallback')

    expect(dialog.className).toContain('bg-[#05070b]')
    expect(dialog.className).toContain('text-white')
    expect(dialog.className).not.toContain('bg-ink')
    expect(viewport.className).toContain('bg-[#05070b]')
    expect(viewport.className).not.toContain('bg-ink')
    expect(screen.getByTestId('pwa-workflow-camera-fallback-message')).toBeVisible()
    expect(fallback).toBeVisible()
  })

  test('stops the active stream when the user cancels', async () => {
    const { stream, tracks } = createStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    const onClose = vi.fn()
    setMediaDevices({ getUserMedia })
    mockVideoPlay()

    renderCamera({ onClose })

    expect(await screen.findByTestId('pwa-workflow-camera-video')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    expect(tracks[0].stop).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
