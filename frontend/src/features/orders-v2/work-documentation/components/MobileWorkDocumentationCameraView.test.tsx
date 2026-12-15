import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MobileWorkDocumentationCameraView } from './MobileWorkDocumentationCameraView'

function createMockStream() {
  const stop = vi.fn()

  return {
    stream: {
      getTracks: () => [{ stop }],
    } as unknown as MediaStream,
    stop,
  }
}

describe('MobileWorkDocumentationCameraView', () => {
  beforeEach(() => {
    vi.restoreAllMocks()

    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: vi.fn().mockResolvedValue(undefined),
    })

    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
      configurable: true,
      get: () => 1920,
    })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
      configurable: true,
      get: () => 1080,
    })

    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        drawImage: vi.fn(),
      }),
    })
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: BlobCallback) => callback(new Blob(['image'], { type: 'image/jpeg' }))),
    })

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:captured-image')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  })

  test('po otwarciu inicjalizuje kamerę i przechodzi do ready', async () => {
    const { stream } = createMockStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })

    render(
      <MobileWorkDocumentationCameraView
        isOpen
        onClose={vi.fn()}
        onCapture={vi.fn()}
        onAccept={vi.fn()}
        slotLabel="Zdjecie 1"
      />,
    )

    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText('Zdjecie 1')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Zrob zdjecie' })).toBeInTheDocument()
  })

  test('po błędzie pozwala ponowić próbę i przechodzi do ready', async () => {
    const firstError = new Error('camera unavailable')
    const { stream } = createMockStream()
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(firstError)
      .mockResolvedValueOnce(stream)

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })

    render(
      <MobileWorkDocumentationCameraView
        isOpen
        onClose={vi.fn()}
        onCapture={vi.fn()}
        onAccept={vi.fn()}
        slotLabel="Zdjecie 1"
      />,
    )

    await waitFor(() => expect(screen.getByText('Nie mozna uzyskac dostepu do kamery')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Sprobuj ponownie' }))

    await waitFor(() => expect(getUserMedia.mock.calls.length).toBeGreaterThanOrEqual(2))
    await waitFor(() => expect(screen.getByText('Zdjecie 1')).toBeInTheDocument())
  })

  test('zamknięcie i ponowne otwarcie resetuje przechwycony podgląd', async () => {
    const { stream } = createMockStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    const onCapture = vi.fn()

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })

    const { rerender } = render(
      <MobileWorkDocumentationCameraView
        isOpen
        onClose={vi.fn()}
        onCapture={onCapture}
        onAccept={vi.fn()}
        slotLabel="Zdjecie 1"
      />,
    )

    await waitFor(() => expect(screen.getByText('Zdjecie 1')).toBeInTheDocument())

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Zrob zdjecie' }))
    })

    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    expect(screen.getByAltText('Captured')).toBeInTheDocument()

    rerender(
      <MobileWorkDocumentationCameraView
        isOpen={false}
        onClose={vi.fn()}
        onCapture={onCapture}
        onAccept={vi.fn()}
        slotLabel="Zdjecie 1"
      />,
    )

    rerender(
      <MobileWorkDocumentationCameraView
        isOpen
        onClose={vi.fn()}
        onCapture={onCapture}
        onAccept={vi.fn()}
        slotLabel="Zdjecie 1"
      />,
    )

    await waitFor(() => expect(screen.queryByAltText('Captured')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByText('Zdjecie 1')).toBeInTheDocument())
  })
})
