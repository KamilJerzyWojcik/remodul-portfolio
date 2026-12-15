import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowDuringCroPage } from './TaskWorkflowDuringCroPage'

const useDuringWorkflowMock = vi.fn()

vi.mock('./useDuringWorkflow', () => ({
  useDuringWorkflow: (...args: unknown[]) => useDuringWorkflowMock(...args),
  isDuringWorkflowOpen: () => true,
}))

function renderWithProviders(node: ReactNode) {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={['/tasks/order-1/workflow/during/cro']}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/during/cro" element={node} />
          <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
          <Route path="/tasks/:orderId" element={<div data-testid="task-details-route" />} />
        </Routes>
      </MemoryRouter>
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
  setMediaDevices({ getUserMedia: vi.fn().mockResolvedValue(stream) })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
}

describe('TaskWorkflowDuringCroPage', () => {
  afterEach(() => {
    useDuringWorkflowMock.mockReset()
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('passes CRO progress and photo type to the field camera prompt', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '',
        hasAnyData: false,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: false, previewUrl: null, syncState: 'missing' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: false, previewUrl: null, syncState: 'missing' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    fireEvent.click(screen.getByRole('button', { name: /Waga z butlą/ }))
    fireEvent.click(screen.getByTestId('pwa-during-cro-capture-trigger'))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('2/2')
    expect(prompt).toHaveTextContent('Waga z butlą')
    expect(prompt).toHaveTextContent('CRO')
  })

  test('uses an explicit cancel-photo action while editing a CRO photo', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '',
        hasAnyData: false,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: false, previewUrl: null, syncState: 'missing' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: false, previewUrl: null, syncState: 'missing' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    fireEvent.click(screen.getByRole('button', { name: /Waga z butlą/ }))

    expect(screen.getByRole('button', { name: 'Anuluj zdjęcie' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wróć' })).not.toBeInTheDocument()
  })

  test('auto-opens the field camera after clicking an already saved CRO photo', async () => {
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    } as unknown as MediaStream)
    setMediaDevices({ getUserMedia })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    fireEvent.click(screen.getByRole('button', { name: /Tabliczka znamionowa/ }))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    expect(within(camera).getByTestId('pwa-workflow-camera-prompt')).toHaveTextContent('Tabliczka znamionowa')
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1))
  })

  test('returns to the CRO screen when an auto-opened CRO camera is cancelled', async () => {
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    } as unknown as MediaStream)
    setMediaDevices({ getUserMedia })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    fireEvent.click(screen.getByRole('button', { name: /Tabliczka znamionowa/ }))
    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(screen.getByTestId('pwa-during-cro-page')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-cro-capture-card')).not.toBeInTheDocument()
  })

  test('shows a readable error and keeps the user on CRO screen when delegation fails', async () => {
    const delegateCroToCoordinator = vi.fn().mockRejectedValue(new Error('Delegacja nie powiodła się.'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator,
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Deleguj do koordynatora' }))
    fireEvent.click(screen.getByRole('button', { name: 'Potwierdź' }))

    await waitFor(() => expect(delegateCroToCoordinator).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('pwa-during-cro-page')).toBeInTheDocument()
    expect(screen.getByText('Nie udało się oddelegować CRO. Spróbuj ponownie.')).toBeInTheDocument()
  })

  test('shows small preview thumbnails for already saved CRO photos', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    expect(screen.getByAltText('Tabliczka znamionowa')).toBeInTheDocument()
    expect(screen.getByAltText('Waga z butlą')).toBeInTheDocument()
  })

  test('keeps CRO quantity local while typing and saves it on blur', () => {
    const setCroQuantity = vi.fn()

    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '',
        hasAnyData: false,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: false, previewUrl: null, syncState: 'missing' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: false, previewUrl: null, syncState: 'missing' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity,
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    const quantityInput = screen.getByTestId('pwa-during-cro-quantity') as HTMLInputElement
    fireEvent.change(quantityInput, { target: { value: '7.5' } })

    expect(quantityInput).toHaveValue('7.5')
    expect(setCroQuantity).not.toHaveBeenCalled()

    fireEvent.blur(quantityInput)

    expect(setCroQuantity).toHaveBeenCalledTimes(1)
    expect(setCroQuantity).toHaveBeenCalledWith('7.5')
  })

  test('rejects non-numeric CRO quantity input before saving', () => {
    const setCroQuantity = vi.fn()

    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '',
        hasAnyData: false,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: false, previewUrl: null, syncState: 'missing' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: false, previewUrl: null, syncState: 'missing' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity,
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    const quantityInput = screen.getByTestId('pwa-during-cro-quantity') as HTMLInputElement
    fireEvent.change(quantityInput, { target: { value: 'abc' } })
    fireEvent.blur(quantityInput)

    expect(quantityInput).toHaveValue('')
    expect(setCroQuantity).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Wpisz ilość gazu jako liczbę w kg.')
  })

  test('hides saved CRO previews while delegation is in progress', async () => {
    let resolveDelegate: () => void = () => undefined
    const delegateCroToCoordinator = vi.fn().mockImplementation(() => new Promise<void>((resolve) => {
      resolveDelegate = resolve
    }))

    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'pending_measurement',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator,
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    expect(screen.getByAltText('Tabliczka znamionowa')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Deleguj do koordynatora' }))
    fireEvent.click(screen.getByRole('button', { name: 'Potwierdź' }))

    await waitFor(() => expect(delegateCroToCoordinator).toHaveBeenCalledTimes(1))
    expect(screen.queryByAltText('Tabliczka znamionowa')).not.toBeInTheDocument()
    expect(screen.queryByAltText('Waga z butlą')).not.toBeInTheDocument()

    resolveDelegate()
  })

  test('shows a primary return action after complete CRO while keeping delegation available', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      croDetail: {
        required: true,
        status: 'measured',
        quantityKg: '14.2',
        hasAnyData: true,
        photos: [
          { key: 'nameplate', label: 'Tabliczka znamionowa', done: true, previewUrl: '/preview/nameplate', syncState: 'done' },
          { key: 'scaleWithCylinder', label: 'Waga z butlą', done: true, previewUrl: '/preview/scale', syncState: 'done' },
        ],
      },
      refreshWorkflow: vi.fn(),
      saveCroPhoto: vi.fn(),
      setCroQuantity: vi.fn(),
      delegateCroToCoordinator: vi.fn(),
      resumeCroMeasurement: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringCroPage />)

    expect(screen.queryByText('Koordynator widzi stan CRO w dokumentacji prac na bieżąco po zapisaniu danych.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deleguj do koordynatora' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-cro-back-to-overview'))

    expect(screen.getByTestId('during-route')).toBeInTheDocument()
  })
})
