import { StrictMode, type ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { Camera } from 'lucide-react'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { WorkflowPhotoCaptureStage, WorkflowPhotoReviewStage } from './WorkflowPhotoStage'

function renderWithI18n(node: ReactNode) {
  return render(
    <I18nProvider initialLanguage="pl">
      {node}
    </I18nProvider>,
  )
}

function setMediaDevices(value: { getUserMedia: ReturnType<typeof vi.fn> } | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value,
  })
}

function mockCameraStream() {
  const stream = {
    getTracks: () => [{ stop: vi.fn() }],
  } as unknown as MediaStream
  const getUserMedia = vi.fn().mockResolvedValue(stream)
  setMediaDevices({ getUserMedia })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
    callback(new Blob(['frame'], { type: type ?? 'image/jpeg' }))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

  return getUserMedia
}

describe('WorkflowPhotoStage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('opens the in-app camera and passes the captured file through the shared capture shell', async () => {
    const getUserMedia = mockCameraStream()
    const onFileSelected = vi.fn()

    renderWithI18n(
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
      />,
    )

    fireEvent.click(screen.getByTestId('capture-trigger'))

    const video = await screen.findByTestId('pwa-workflow-camera-video') as HTMLVideoElement
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 })
    fireEvent.click(screen.getByTestId('pwa-workflow-camera-shutter'))

    await waitFor(() => expect(onFileSelected).toHaveBeenCalledWith(expect.any(File)))
    expect(getUserMedia).toHaveBeenCalledTimes(1)
  })

  test('auto-opens only once per request key and opens again for a new guided target', async () => {
    mockCameraStream()
    const onFileSelected = vi.fn()
    const onAutoOpenConsumed = vi.fn()
    const onAutoOpenCancelled = vi.fn()

    const renderStage = (autoOpenRequestKey: string) => (
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
        autoOpenCamera
        autoOpenRequestKey={autoOpenRequestKey}
        onAutoOpenConsumed={onAutoOpenConsumed}
        onAutoOpenCancelled={onAutoOpenCancelled}
      />
    )

    const { rerender } = renderWithI18n(renderStage('target-1'))

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()
    expect(onAutoOpenConsumed).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))
    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(onAutoOpenConsumed).toHaveBeenCalledTimes(1)
    expect(onAutoOpenCancelled).toHaveBeenCalledTimes(1)

    rerender(
      <I18nProvider initialLanguage="pl">
        {renderStage('target-1')}
      </I18nProvider>,
    )
    expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument()
    expect(onAutoOpenConsumed).toHaveBeenCalledTimes(1)
    expect(onAutoOpenCancelled).toHaveBeenCalledTimes(1)

    rerender(
      <I18nProvider initialLanguage="pl">
        {renderStage('target-2')}
      </I18nProvider>,
    )
    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()
    expect(onAutoOpenConsumed).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))
    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(onAutoOpenConsumed).toHaveBeenCalledTimes(2)
    expect(onAutoOpenCancelled).toHaveBeenCalledTimes(2)
  })

  test('does not treat a manually opened camera as an auto-open cancellation', async () => {
    mockCameraStream()
    const onFileSelected = vi.fn()
    const onAutoOpenCancelled = vi.fn()

    renderWithI18n(
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
        onAutoOpenCancelled={onAutoOpenCancelled}
      />,
    )

    fireEvent.click(screen.getByTestId('capture-trigger'))
    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(onAutoOpenCancelled).not.toHaveBeenCalled()
  })

  test('auto-opens in React StrictMode after the probe effect is cleaned up', async () => {
    mockCameraStream()
    const onFileSelected = vi.fn()
    const onAutoOpenConsumed = vi.fn()

    render(
      <StrictMode>
        <I18nProvider initialLanguage="pl">
          <WorkflowPhotoCaptureStage
            badge={<Camera className="h-8 w-8 text-white" />}
            title="Przód"
            body="Zrób zdjęcie."
            triggerLabel="Zrób zdjęcie"
            onFileSelected={onFileSelected}
            testId="capture-stage"
            triggerTestId="capture-trigger"
            fileInputTestId="capture-input"
            autoOpenCamera
            autoOpenRequestKey="strict-target"
            onAutoOpenConsumed={onAutoOpenConsumed}
          />
        </I18nProvider>
      </StrictMode>,
    )

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()
    expect(onAutoOpenConsumed).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))
    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(onAutoOpenConsumed).toHaveBeenCalledTimes(1)
  })

  test('keeps the shared file input fallback wired to the selected file handler', () => {
    const onFileSelected = vi.fn()

    renderWithI18n(
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
      />,
    )

    fireEvent.change(screen.getByTestId('capture-input'), {
      target: {
        files: [new File(['front'], 'front.jpg', { type: 'image/jpeg' })],
      },
    })

    expect(onFileSelected).toHaveBeenCalledWith(expect.any(File))
  })

  test('opens the system input from the camera fallback and waits for a selected file', async () => {
    const onFileSelected = vi.fn()
    const inputClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
    setMediaDevices(undefined)

    renderWithI18n(
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
      />,
    )

    fireEvent.click(screen.getByTestId('capture-trigger'))
    fireEvent.click(await screen.findByTestId('pwa-workflow-camera-fallback'))

    expect(inputClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('pwa-workflow-camera-fallback')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('capture-input'), {
      target: {
        files: [new File(['front'], 'front.jpg', { type: 'image/jpeg' })],
      },
    })

    expect(onFileSelected).toHaveBeenCalledWith(expect.any(File))
    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
  })

  test('shows the shared camera fallback from auto-open when browser camera is unavailable', async () => {
    const onFileSelected = vi.fn()
    setMediaDevices(undefined)

    renderWithI18n(
      <WorkflowPhotoCaptureStage
        badge={<Camera className="h-8 w-8 text-white" />}
        title="Przód"
        body="Zrób zdjęcie."
        triggerLabel="Zrób zdjęcie"
        onFileSelected={onFileSelected}
        testId="capture-stage"
        triggerTestId="capture-trigger"
        fileInputTestId="capture-input"
        autoOpenCamera
        autoOpenRequestKey="missing-camera"
      />,
    )

    expect(await screen.findByTestId('pwa-workflow-camera-fallback')).toBeInTheDocument()
    expect(onFileSelected).not.toHaveBeenCalled()
  })

  test('renders preview and shared actions inside the review shell', () => {
    render(
      <WorkflowPhotoReviewStage
        testId="review-stage"
        badge={<>Podgląd</>}
        title="Przód"
        body="Sprawdź zdjęcie."
        previewSrc="/preview/front"
        previewAlt="Przód"
        previewFallback={<Camera className="h-10 w-10 text-muted" />}
        primaryAction={<button type="button">Zatwierdź</button>}
        secondaryAction={<button type="button">Zrób ponownie</button>}
      >
        <div>Dodatkowa treść</div>
      </WorkflowPhotoReviewStage>,
    )

    expect(screen.getByTestId('review-stage')).toBeInTheDocument()
    expect(screen.getByAltText('Przód')).toBeInTheDocument()
    expect(screen.getByText('Dodatkowa treść')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zatwierdź' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zrób ponownie' })).toBeInTheDocument()
  })
})
