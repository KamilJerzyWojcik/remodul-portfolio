import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowAfterEditorPage } from './TaskWorkflowAfterEditorPage'

const useAfterWorkflowMock = vi.fn()

vi.mock('./useAfterWorkflow', () => ({
  useAfterWorkflow: (...args: unknown[]) => useAfterWorkflowMock(...args),
}))

vi.mock('./useWorkflowPhotoPreviews', () => ({
  useWorkflowPhotoPreviews: () => ({}),
}))

function createWorkflowValue(overrides: Record<string, unknown> = {}) {
  return {
    afterWork: {
      state: 'draft',
      guardState: 'ready',
      requiredCompleted: 0,
      requiredTotal: 2,
      canSubmit: false,
      canEdit: true,
      submitLabel: 'Wyślij do akceptacji',
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots: [
        { slotId: 'room-after-demolition', label: 'Lokal po demontażu', helper: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.', status: 'current', photo: null },
        { slotId: 'work-area-after', label: 'Miejsce po pracach', helper: 'Pokaż miejsce prac po demontażu i uporządkowaniu.', status: 'pending', photo: null },
      ],
      extras: [],
      lastDecisionNote: null,
      nextRequiredSlotId: 'room-after-demolition',
      nextRequiredSlotLabel: 'Lokal po demontażu',
      nextRequiredSlotHelper: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.',
      primaryAction: {
        kind: 'open-next-required',
        label: 'Zrób zdjęcie: Lokal po demontażu',
        slotId: 'room-after-demolition',
        enabled: true,
      },
      extraCount: 0,
    },
    refreshWorkflow: vi.fn(),
    queueSubmit: vi.fn(),
    finalizeAfter: vi.fn(),
    retryFailedSubmit: vi.fn(),
    retryFailedPhotoSync: vi.fn(),
    saveAfterWorkEditorDraft: vi.fn().mockResolvedValue(undefined),
    retryEntry: vi.fn(),
    session: {
      version: 2,
      startIntent: null,
      submitIntent: null,
      entries: [],
      editor: null,
      sessionVersion: 0,
    },
    isSnapshotRestorePending: false,
    error: null,
    ...overrides,
  }
}

function renderWithProviders(
  node: ReactNode,
  initialEntry: string | { pathname: string; state?: unknown } = '/tasks/order-1/workflow/after/slot/room-after-demolition',
) {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/after/slot/:slotId" element={node} />
          <Route path="/tasks/:orderId/workflow/after/extra/:entryId" element={node} />
          <Route path="/tasks/:orderId/workflow/after" element={<div data-testid="after-work-route" />} />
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

describe('TaskWorkflowAfterEditorPage', () => {
  afterEach(() => {
    useAfterWorkflowMock.mockReset()
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('auto-opens the field camera for a manually opened empty after-work slot', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowAfterEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/after/slot/room-after-demolition',
        state: {
          afterWorkFlowMode: 'manual-edit',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    expect(within(camera).getByTestId('pwa-workflow-camera-prompt')).toHaveTextContent('Lokal po demontażu')
    expect(screen.getByTestId('pwa-after-work-editor-capture-card')).toBeInTheDocument()
  })

  test('returns to the after-work overview when an auto-opened camera is cancelled', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())
    mockCameraStream()

    renderWithProviders(
      <TaskWorkflowAfterEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/after/slot/room-after-demolition',
        state: {
          afterWorkFlowMode: 'manual-edit',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.getByTestId('after-work-route')).toBeInTheDocument())
    expect(screen.queryByTestId('pwa-after-work-editor-capture-card')).not.toBeInTheDocument()
  })

  test('manual empty after-work slot confirms with return-to-order copy and goes back to overview', async () => {
    const saveAfterWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:after-manual-slot')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      saveAfterWorkEditorDraft: saveAfterWorkEditorDraftMock,
    }))

    renderWithProviders(
      <TaskWorkflowAfterEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/after/slot/room-after-demolition',
        state: {
          afterWorkFlowMode: 'manual-edit',
          workflowPhotoAutoOpenCamera: true,
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-after-work-editor-file-input'), {
      target: {
        files: [new File(['after'], 'room-after-demolition.png', { type: 'image/png' })],
      },
    })

    expect(screen.getByTestId('pwa-after-work-review-confirm')).toHaveTextContent('Zapisz i wróć do zlecenia')

    fireEvent.click(screen.getByTestId('pwa-after-work-review-confirm'))

    await waitFor(() => expect(saveAfterWorkEditorDraftMock).toHaveBeenCalledWith({
      target: { targetType: 'slot', targetId: 'room-after-demolition' },
      file: expect.any(File),
      tags: {
        mainTag: { kind: 'preset', value: 'Lokal po demontażu' },
        additionalTags: [],
      },
    }))
    await waitFor(() => expect(screen.getByTestId('after-work-route')).toBeInTheDocument())
  })

  test('guided after-work slot keeps continue copy and opens the next required slot', async () => {
    const saveAfterWorkEditorDraftMock = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:after-guided-slot')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn())
    mockCameraStream()
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      saveAfterWorkEditorDraft: saveAfterWorkEditorDraftMock,
    }))

    renderWithProviders(
      <TaskWorkflowAfterEditorPage />,
      {
        pathname: '/tasks/order-1/workflow/after/slot/room-after-demolition',
        state: {
          afterWorkFlowMode: 'guided-required',
        },
      },
    )

    fireEvent.change(screen.getByTestId('pwa-after-work-editor-file-input'), {
      target: {
        files: [new File(['after'], 'room-after-demolition.png', { type: 'image/png' })],
      },
    })

    expect(screen.getByTestId('pwa-after-work-review-confirm')).toHaveTextContent('Zapisz i przejdź dalej')

    fireEvent.click(screen.getByTestId('pwa-after-work-review-confirm'))

    await waitFor(() => expect(saveAfterWorkEditorDraftMock).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('pwa-after-work-editor-capture-card')).toBeInTheDocument())
    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    expect(within(camera).getByTestId('pwa-workflow-camera-prompt')).toHaveTextContent('Miejsce po pracach')
  })
})
