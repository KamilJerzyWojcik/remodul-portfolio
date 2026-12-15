import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowStartWorkEditorPage } from './TaskWorkflowStartWorkEditorPage'

const useTaskWorkflowMock = vi.fn()

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ session: null }),
}))

vi.mock('./useTaskWorkflow', () => ({
  useTaskWorkflow: (...args: unknown[]) => useTaskWorkflowMock(...args),
}))

vi.mock('./useWorkflowPhotoPreviews', () => ({
  useWorkflowPhotoPreviews: () => ({
    'slot:worksite': 'blob:preview-1',
    'extra:test-1': 'blob:preview-extra-1',
  }),
}))

function createPhoto(overrides: Record<string, unknown> = {}) {
  return {
    entryId: 'slot:worksite',
    mediaId: 'media-1',
    clientMediaId: 'start-work-worksite-local-1',
    slotId: 'worksite',
    replaceTargetMediaId: 'media-1',
    blobKey: null,
    previewUrl: '/preview/1',
    contentType: 'image/jpeg',
    alt: 'Miejsce pracy',
    mainTag: { kind: 'preset', value: 'stan-ogolny' },
    additionalTags: [],
    syncState: 'synced',
    syncError: null,
    ...overrides,
  }
}

function createWorkflowValue(overrides: Record<string, unknown> = {}) {
  return {
    session: {
      version: 2,
      startIntent: null,
      submitIntent: null,
      entries: [],
      editor: null,
      sessionVersion: 1,
    },
    isSnapshotRestorePending: false,
    startWork: {
      guardState: 'ready',
      canEdit: true,
      requiredSlots: [
        {
          slotId: 'worksite',
          label: 'Miejsce pracy',
          helper: 'Pokaż miejsce i warunki startowe.',
          status: 'done',
          photo: createPhoto(),
        },
        { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż główny element.', status: 'current', photo: null },
        { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście.', status: 'pending', photo: null },
      ],
      extras: [],
      state: 'draft',
      requiredCompleted: 1,
      canSubmit: false,
      submitLabel: 'Wyślij do zatwierdzenia',
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      lastDecisionNote: null,
      nextRequiredSlotId: 'main-element',
      nextRequiredSlotLabel: 'Główny element',
      nextRequiredSlotHelper: 'Pokaż główny element.',
      primaryAction: {
        kind: 'open-next-required',
        label: 'Dalej: Główny element',
        slotId: 'main-element',
        enabled: true,
      },
      extraCount: 0,
    },
    refreshWorkflow: vi.fn(),
    saveStartWorkEditorDraft: vi.fn().mockResolvedValue(undefined),
    retryEntry: vi.fn(),
    queueSubmit: vi.fn(),
    retryFailedSubmit: vi.fn(),
    retryFailedPhotoSync: vi.fn(),
    error: null,
    workflow: null,
    ...overrides,
  }
}

function renderWithProviders(
  node: ReactNode,
  initialEntry: string | { pathname: string; state?: unknown } = '/tasks/order-1/workflow/start-work/slot/worksite',
) {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/start-work/slot/:slotId" element={node} />
          <Route path="/tasks/:orderId/workflow/start-work/extra/:entryId" element={node} />
          <Route path="/tasks/:orderId/workflow/start-work" element={<div data-testid="start-work-route" />} />
          <Route path="/tasks/:orderId" element={<div data-testid="details-route" />} />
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

function mockCameraCapture() {
  mockCameraStream()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
    callback(new Blob(['frame'], { type: type ?? 'image/jpeg' }))
  })
}

describe('TaskWorkflowStartWorkEditorPage', () => {
  afterEach(() => {
    useTaskWorkflowMock.mockReset()
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('passes the current required slot progress and label to the field camera', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      '/tasks/order-1/workflow/start-work/slot/main-element',
    )

    expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pwa-start-work-editor-trigger'))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('2/3')
    expect(prompt).toHaveTextContent('Główny element')
    expect(within(camera).getByTestId('pwa-workflow-camera-shutter')).toHaveAccessibleName('Zrób zdjęcie: 2/3 Główny element')
    expect(within(camera).queryByText('Aparat jest gotowy w trybie terenowym')).not.toBeInTheDocument()
  })

  test('auto-opens the field camera for a guided empty required slot', async () => {
    const baseWorkflow = createWorkflowValue()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...baseWorkflow.startWork,
        requiredCompleted: 0,
        requiredSlots: [
          { slotId: 'worksite', label: 'Miejsce pracy', helper: 'Pokaż miejsce i warunki startowe.', status: 'current', photo: null },
          { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż główny element.', status: 'pending', photo: null },
          { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście.', status: 'pending', photo: null },
        ],
        nextRequiredSlotId: 'worksite',
        nextRequiredSlotLabel: 'Miejsce pracy',
        nextRequiredSlotHelper: 'Pokaż miejsce i warunki startowe.',
        primaryAction: {
          kind: 'open-next-required',
          label: 'Zrób zdjęcie: Miejsce pracy',
          slotId: 'worksite',
          enabled: true,
        },
      },
    }))
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/start-work/slot/worksite',
        state: {
          startWorkFlowMode: 'guided-required',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('1/3')
    expect(prompt).toHaveTextContent('Miejsce pracy')
    expect(within(camera).getByTestId('pwa-workflow-camera-shutter')).toHaveAccessibleName('Zrób zdjęcie: 1/3 Miejsce pracy')
  })

  test('returns to the start-work overview when an auto-opened camera is cancelled', async () => {
    const baseWorkflow = createWorkflowValue()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...baseWorkflow.startWork,
        requiredCompleted: 0,
        requiredSlots: [
          { slotId: 'worksite', label: 'Miejsce pracy', helper: 'Pokaż miejsce i warunki startowe.', status: 'current', photo: null },
          { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż główny element.', status: 'pending', photo: null },
          { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście.', status: 'pending', photo: null },
        ],
      },
    }))
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/start-work/slot/worksite',
        state: {
          startWorkFlowMode: 'guided-required',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
    expect(screen.queryByTestId('pwa-start-work-editor-capture-card')).not.toBeInTheDocument()
  })

  test('auto-opens the field camera for a manually opened empty required slot', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/start-work/slot/main-element',
        state: {
          startWorkFlowMode: 'manual-edit',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('2/3')
    expect(prompt).toHaveTextContent('Główny element')
  })

  test('manual empty slot confirms with return-to-order copy and goes back to the start-work overview', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:manual-slot')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/start-work/slot/main-element',
        state: {
          startWorkFlowMode: 'manual-edit',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: {
        files: [new File(['main'], 'main-element.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Stan ogólny' }))

    expect(screen.getByTestId('pwa-start-work-review-confirm')).toHaveTextContent('Zapisz i wróć do zlecenia')

    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(saveStartWorkEditorDraftMock).toHaveBeenCalledWith({
      target: { targetType: 'slot', targetId: 'main-element' },
      file: expect.any(File),
      tags: {
        mainTag: { kind: 'preset', value: 'stan-ogolny' },
        additionalTags: [],
      },
    }))
    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
  })

  test('leaves unchanged existing photo navigation to the shared PWA shell without saving', () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    const view = renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    expect(screen.queryByRole('button', { name: 'Wróć' })).not.toBeInTheDocument()
    view.unmount()
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
  })

  test('keeps a replacement file in the local draft and discards it on back', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    const revokeObjectUrlMock = vi.fn()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrlMock)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    const view = renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    const file = new File(['image'], 'replacement.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: { files: [file] },
    })

    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('pwa-start-work-review-preview')).toHaveAttribute('src', 'blob:local-replacement')

    view.unmount()
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:local-replacement')
  })

  test('keeps an in-app camera replacement in the local draft and discards it on back', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    const revokeObjectUrlMock = vi.fn()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:camera-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrlMock)
    mockCameraCapture()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    const view = renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-review-replace'))
    const video = await screen.findByTestId('pwa-workflow-camera-video') as HTMLVideoElement
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 })
    fireEvent.click(screen.getByTestId('pwa-workflow-camera-shutter'))

    await waitFor(() => expect(screen.getByTestId('pwa-start-work-review-preview')).toHaveAttribute('src', 'blob:camera-replacement'))
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()

    view.unmount()
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:camera-replacement')
  })

  test('keeps the fallback visible on Start work replacement until a file is selected', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    const inputClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fallback-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    setMediaDevices(undefined)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-review-replace'))
    const fallback = await screen.findByTestId('pwa-workflow-camera-fallback')
    expect(fallback).toHaveAccessibleName('Zrób lub dodaj zdjęcie: 1/3 Miejsce pracy')

    fireEvent.click(fallback)

    expect(inputClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('pwa-workflow-camera-fallback')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: {
        files: [new File(['image'], 'replacement.jpg', { type: 'image/jpeg' })],
      },
    })

    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(screen.getByTestId('pwa-start-work-review-preview')).toHaveAttribute('src', 'blob:fallback-replacement')
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
  })

  test('confirms a replacement by sending one draft command to the runtime', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    const file = new File(['image'], 'replacement.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: { files: [file] },
    })
    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(saveStartWorkEditorDraftMock).toHaveBeenCalledTimes(1))
    expect(saveStartWorkEditorDraftMock).toHaveBeenCalledWith({
      target: { targetType: 'slot', targetId: 'worksite' },
      file,
      tags: {
        mainTag: { kind: 'preset', value: 'stan-ogolny' },
        additionalTags: [],
      },
    })
    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
  })

  test('explains why a new K1 photo cannot be confirmed before choosing the main tag', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:new-photo')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      '/tasks/order-1/workflow/start-work/slot/main-element',
    )

    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: {
        files: [new File(['main'], 'main-element.png', { type: 'image/png' })],
      },
    })

    expect(screen.getByTestId('pwa-start-work-review-confirm')).toBeDisabled()
    expect(screen.getByTestId('pwa-start-work-review-tag-blocker')).toHaveTextContent(
      'Wybierz tag główny, żeby zapisać zdjęcie.',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Stan ogólny' }))

    await waitFor(() =>
      expect(screen.queryByTestId('pwa-start-work-review-tag-blocker')).not.toBeInTheDocument(),
    )
    expect(screen.getByTestId('pwa-start-work-review-confirm')).not.toBeDisabled()
  })

  test('confirms tag-only changes without requiring a new file', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Punkt demontażu' }))
    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(saveStartWorkEditorDraftMock).toHaveBeenCalledTimes(1))
    expect(saveStartWorkEditorDraftMock).toHaveBeenCalledWith({
      target: { targetType: 'slot', targetId: 'worksite' },
      file: null,
      tags: {
        mainTag: { kind: 'preset', value: 'stan-ogolny' },
        additionalTags: [{ kind: 'preset', value: 'punkt-demontazu' }],
      },
    })
    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
  })

  test('does not call the runtime when unchanged confirm is used', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
    expect(saveStartWorkEditorDraftMock).not.toHaveBeenCalled()
  })

  test('moves to the next required slot and auto-opens the camera after confirming a guided replacement', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    mockCameraStream()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({ saveStartWorkEditorDraft: saveStartWorkEditorDraftMock }))

    renderWithProviders(
      <TaskWorkflowStartWorkEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/start-work/slot/worksite',
        state: { startWorkFlowMode: 'guided-required' },
      },
    )

    const file = new File(['image'], 'replacement.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: { files: [file] },
    })
    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(saveStartWorkEditorDraftMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('pwa-start-work-editor-capture-card')).toBeInTheDocument())
    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('2/3')
    expect(prompt).toHaveTextContent('Główny element')
  })

  test('supports replacing an existing extra photo on the canonical extra route', async () => {
    const saveStartWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-extra-replacement')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      saveStartWorkEditorDraft: saveStartWorkEditorDraftMock,
      startWork: {
        ...createWorkflowValue().startWork,
        requiredSlots: [
          { slotId: 'worksite', label: 'Miejsce pracy', helper: 'Pokaż miejsce i warunki startowe.', status: 'current', photo: null },
          { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż główny element.', status: 'pending', photo: null },
          { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście.', status: 'pending', photo: null },
        ],
        extras: [
          createPhoto({
            entryId: 'extra:test-1',
            mediaId: 'media-extra-1',
            clientMediaId: 'start-work-extra-local-1',
            slotId: 'extra',
            alt: 'Dodatkowe zdjęcie 1',
          }),
        ],
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />, '/tasks/order-1/workflow/start-work/extra/extra:test-1')

    const file = new File(['image'], 'extra-replacement.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-start-work-editor-file-input'), {
      target: { files: [file] },
    })
    fireEvent.click(screen.getByTestId('pwa-start-work-review-confirm'))

    await waitFor(() => expect(saveStartWorkEditorDraftMock).toHaveBeenCalledWith({
      target: { targetType: 'extra', targetId: 'extra:test-1' },
      file,
      tags: {
        mainTag: { kind: 'preset', value: 'stan-ogolny' },
        additionalTags: [],
      },
    }))
    await waitFor(() => expect(screen.getByTestId('start-work-route')).toBeInTheDocument())
  })

  test('returns to order details when the step is no longer editable because it waits for coordinator approval', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...createWorkflowValue().startWork,
        state: 'waiting',
        canEdit: false,
        submitPending: false,
        primaryAction: {
          kind: 'none',
          label: '',
          slotId: null,
          enabled: false,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkEditorPage />)

    await waitFor(() => expect(screen.getByTestId('details-route')).toBeInTheDocument())
  })
})
