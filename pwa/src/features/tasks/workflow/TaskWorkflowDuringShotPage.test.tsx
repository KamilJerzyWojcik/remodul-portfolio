import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowDuringShotPage } from './TaskWorkflowDuringShotPage'
import type { DuringObjectDetailVm } from './duringWorkflowTypes'

const useDuringWorkflowMock = vi.fn()

vi.mock('./useDuringWorkflow', () => ({
  useDuringWorkflow: (...args: unknown[]) => useDuringWorkflowMock(...args),
  isDuringWorkflowOpen: () => true,
}))

function renderWithProviders(
  node: ReactNode,
  options: {
    pathname?: string
    state?: unknown
  } = {},
) {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={[{
        pathname: options.pathname ?? '/tasks/order-1/workflow/during/object/local-object-1/shot/front',
        state: options.state,
      }]}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/during/object/:objectId/shot/:shotKey" element={node} />
          <Route path="/tasks/:orderId/workflow/during/object/:objectId" element={<div data-testid="during-object-route" />} />
          <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
          <Route path="/tasks/:orderId" element={<div data-testid="task-details-route" />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

function createObjectDetail(): DuringObjectDetailVm {
  return {
    objectId: 'local-object-1',
    name: 'Skraplacz 4',
    isClientWarehouse: true,
    isMissingOnStore: false,
    isCancelledWithReason: false,
    cancellationReason: null,
    cancelledAt: null,
    cancelledByRole: null,
    badge: 'Magazyn klienta',
    syncError: null,
    isLocalOnly: true,
    nextRequiredShotKey: 'right' as const,
    requiredCompleted: 1,
    requiredProgressLabel: '1/4',
    primaryAction: {
      kind: 'continue-required' as const,
      enabled: true,
      shotKey: 'right' as const,
    },
    requiredShots: [
      { key: 'front' as const, label: 'Przód', done: true, status: 'confirmed' as const, previewUrl: 'blob:front', syncState: 'done' as const, syncError: null, interactionKind: 'preview' as const },
      { key: 'right' as const, label: 'Prawy bok', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'next' as const },
      { key: 'left' as const, label: 'Lewy bok', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'locked' as const },
      { key: 'back' as const, label: 'Tył', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'locked' as const },
    ],
    extraPhotos: [],
    canAddExtraPhotos: false,
    canCaptureRequiredShots: true,
    canDelete: false,
  }
}

function createInitialObjectDetail(): DuringObjectDetailVm {
  return {
    ...createObjectDetail(),
    nextRequiredShotKey: 'front' as const,
    requiredCompleted: 0,
    requiredProgressLabel: '0/4',
    primaryAction: {
      kind: 'start-required' as const,
      enabled: true,
      shotKey: 'front' as const,
    },
    requiredShots: [
      { key: 'front' as const, label: 'Przód', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'next' as const },
      { key: 'right' as const, label: 'Prawy bok', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'locked' as const },
      { key: 'left' as const, label: 'Lewy bok', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'locked' as const },
      { key: 'back' as const, label: 'Tył', done: false, status: 'missing' as const, previewUrl: null, syncState: 'missing' as const, syncError: null, interactionKind: 'locked' as const },
    ],
  }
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

describe('TaskWorkflowDuringShotPage', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:captured-shot')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    useDuringWorkflowMock.mockReset()
    setMediaDevices(undefined)
  })

  test('auto-opens the shared field camera from guided route state', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createInitialObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'guided',
          initialStage: 'capture',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('1/4')
    expect(prompt).toHaveTextContent('Przód')
  })

  test('auto-opens the shared field camera from manual route state for an empty required shot', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createInitialObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'capture',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('1/4')
    expect(prompt).toHaveTextContent('Przód')
  })

  test('returns to the object page when an auto-opened required shot camera is cancelled', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createInitialObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'guided',
          initialStage: 'capture',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.getByTestId('during-object-route')).toBeInTheDocument())
    expect(screen.queryByTestId('pwa-during-shot-capture-card')).not.toBeInTheDocument()
  })

  test('manual empty required shot confirms with return-to-object copy and goes back to the object page', async () => {
    const saveObjectShot = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createInitialObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot,
    })

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'capture',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-during-shot-file-input'), {
      target: {
        files: [new File(['front'], 'front.png', { type: 'image/png' })],
      },
    })

    expect(screen.getByRole('button', { name: 'Anuluj zdjęcie' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wróć' })).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-shot-confirm')).toHaveTextContent('Zatwierdź i wróć do obiektu')

    fireEvent.click(screen.getByTestId('pwa-during-shot-confirm'))

    await waitFor(() => expect(saveObjectShot).toHaveBeenCalledWith(
      'local-object-1',
      'front',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByTestId('during-object-route')).toBeInTheDocument())
  })

  test('uses the shot target prompt when replacing an existing required shot', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'preview',
        },
      },
    )

    fireEvent.click(screen.getByTestId('pwa-during-shot-replace'))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('1/4')
    expect(prompt).toHaveTextContent('Przód')
    expect(prompt).toHaveTextContent('Skraplacz 4')
    expect(within(camera).queryByText('Sprawdź Przód obiektu')).not.toBeInTheDocument()
  })

  test('shows the shared fallback when replacing a required shot and browser camera is unavailable', async () => {
    const inputClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })
    setMediaDevices(undefined)

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'preview',
        },
      },
    )

    fireEvent.click(screen.getByTestId('pwa-during-shot-replace'))
    const fallback = await screen.findByTestId('pwa-workflow-camera-fallback')
    expect(fallback).toHaveAccessibleName('Zrób lub dodaj zdjęcie: 1/4 Przód')

    fireEvent.click(fallback)

    expect(inputClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('pwa-workflow-camera-fallback')).toBeInTheDocument()
  })

  test('shows a full-screen preview for an existing required shot and returns to the object page', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'preview',
        },
      },
    )

    expect(screen.getByTestId('pwa-during-shot-preview-page')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zamień zdjęcie' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Wróć do obiektu' }))

    expect(screen.getByTestId('during-object-route')).toBeInTheDocument()
  })

  test('moves to the next required shot after confirming a guided capture', async () => {
    let currentDetail = createInitialObjectDetail()
    const saveObjectShot = vi.fn().mockImplementation(async () => {
      currentDetail = {
        ...currentDetail,
        nextRequiredShotKey: 'right',
        requiredCompleted: 1,
        requiredProgressLabel: '1/4',
        primaryAction: {
          kind: 'continue-required',
          enabled: true,
          shotKey: 'right',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
      }
    })
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => currentDetail,
      refreshWorkflow: vi.fn(),
      saveObjectShot,
    })
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'guided',
          initialStage: 'capture',
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-during-shot-file-input'), {
      target: {
        files: [new File(['front'], 'front.png', { type: 'image/png' })],
      },
    })

    expect(screen.getByTestId('pwa-during-shot-review-page')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-shot-confirm')).toHaveTextContent('Zatwierdź i dalej')

    fireEvent.click(screen.getByTestId('pwa-during-shot-confirm'))

    await waitFor(() => expect(saveObjectShot).toHaveBeenCalledWith(
      'local-object-1',
      'front',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByText('Dodaj Prawy bok obiektu')).toBeInTheDocument())
    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('2/4')
    expect(prompt).toHaveTextContent('Prawy bok')
  })

  test('defaults the current next slot to guided behavior when route state is missing', async () => {
    let currentDetail = createInitialObjectDetail()
    const saveObjectShot = vi.fn().mockImplementation(async () => {
      currentDetail = {
        ...currentDetail,
        nextRequiredShotKey: 'right',
        requiredCompleted: 1,
        requiredProgressLabel: '1/4',
        primaryAction: {
          kind: 'continue-required',
          enabled: true,
          shotKey: 'right',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
      }
    })
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => currentDetail,
      refreshWorkflow: vi.fn(),
      saveObjectShot,
    })

    renderWithProviders(<TaskWorkflowDuringShotPage />)

    fireEvent.change(screen.getByTestId('pwa-during-shot-file-input'), {
      target: {
        files: [new File(['front'], 'front.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByTestId('pwa-during-shot-confirm'))

    await waitFor(() => expect(saveObjectShot).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText('Dodaj Prawy bok obiektu')).toBeInTheDocument())
  })

  test('returns to the object page after replacing an existing shot in manual mode', async () => {
    const saveObjectShot = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot,
    })

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'manual',
          initialStage: 'preview',
        },
      },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Zamień zdjęcie' }))
    fireEvent.change(screen.getByTestId('pwa-during-shot-file-input'), {
      target: {
        files: [new File(['front'], 'front-replace.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByTestId('pwa-during-shot-confirm'))

    await waitFor(() => expect(saveObjectShot).toHaveBeenCalledWith(
      'local-object-1',
      'front',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByTestId('during-object-route')).toBeInTheDocument())
  })

  test('stays on review and shows a friendly error when saving the shot fails', async () => {
    const saveObjectShot = vi.fn().mockRejectedValue(new Error('Network error'))
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createInitialObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot,
    })

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        state: {
          flowMode: 'guided',
          initialStage: 'capture',
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-during-shot-file-input'), {
      target: {
        files: [new File(['front'], 'front.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByTestId('pwa-during-shot-confirm'))

    await waitFor(() => expect(saveObjectShot).toHaveBeenCalled())
    expect(screen.getByTestId('pwa-during-shot-review-page')).toBeInTheDocument()
    expect(screen.getByText('Nie udało się zapisać zdjęcia. Spróbuj ponownie.')).toBeInTheDocument()
    expect(screen.queryByTestId('during-object-route')).not.toBeInTheDocument()
  })

  test('redirects locked future slots back to the object page', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => createObjectDetail(),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
    })

    renderWithProviders(
      <TaskWorkflowDuringShotPage />,
      {
        pathname: '/tasks/order-1/workflow/during/object/local-object-1/shot/left',
      },
    )

    expect(screen.getByTestId('during-object-route')).toBeInTheDocument()
  })
})
