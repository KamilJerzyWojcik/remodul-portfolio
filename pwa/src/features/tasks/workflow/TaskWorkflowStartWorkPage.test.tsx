import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../../auth/AuthContext'
import { TaskWorkflowStartWorkPage } from './TaskWorkflowStartWorkPage'

const useTaskWorkflowMock = vi.fn()

vi.mock('./useTaskWorkflow', () => ({
  useTaskWorkflow: () => useTaskWorkflowMock(),
}))

vi.mock('./useWorkflowPhotoPreviews', () => ({
  useWorkflowPhotoPreviews: () => ({}),
}))

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'worker-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
    ...overrides,
  }
}

function createWorkflowValue(overrides: Record<string, unknown> = {}) {
  return {
    presentation: {
      loading: false,
      statusLabel: 'W trakcie pracy',
      statusTone: 'ready',
      helperText: 'Zrób 3 zdjęcia startowe i wyślij je do akceptacji.',
      decisionNote: null,
      syncStatusLabel: null,
      syncStatusTone: null,
      retrySubmitLabel: null,
      ctaLabel: 'Zacznij',
      ctaDisabled: false,
      stepHref: '/tasks/order-1/workflow/start-work',
      ctaHref: '/tasks/order-1/workflow/start-work/slot/worksite',
      waiting: false,
      progressLabel: '0/3 zdjęcia gotowe',
      activePhotos: [],
      steps: [],
    },
    startWork: {
      state: 'draft',
      guardState: 'ready',
      requiredCompleted: 0,
      canSubmit: false,
      canEdit: true,
      submitLabel: 'Wyślij do zatwierdzenia',
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots: [
        { slotId: 'worksite', label: 'Miejsce pracy', helper: 'Pokaż miejsce i warunki startowe.', status: 'current', photo: null },
        { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż to, co będzie demontowane.', status: 'pending', photo: null },
        { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście i najbliższe otoczenie.', status: 'pending', photo: null },
      ],
      extras: [],
      lastDecisionNote: null,
      nextRequiredSlotId: 'worksite',
      nextRequiredSlotLabel: 'Miejsce pracy',
      nextRequiredSlotHelper: 'Pokaż miejsce i warunki startowe.',
      primaryAction: {
        kind: 'open-next-required',
        label: 'Zrób zdjęcie: Miejsce pracy',
        slotId: 'worksite',
        enabled: true,
      },
      extraCount: 0,
    },
    refreshWorkflow: vi.fn(),
    queueSubmit: vi.fn(),
    retryFailedSubmit: vi.fn(),
    retryFailedPhotoSync: vi.fn(),
    saveStartWorkEditorDraft: vi.fn(),
    retryEntry: vi.fn(),
    session: {
      version: 2,
      startIntent: null,
      submitIntent: null,
      entries: [],
      editor: null,
      sessionVersion: 0,
    },
    editor: null,
    isSnapshotRestorePending: false,
    error: null,
    ...overrides,
  }
}

function SlotRouteProbe() {
  const location = useLocation()

  return (
    <div
      data-testid="slot-route"
      data-route-state={JSON.stringify(location.state ?? null)}
    />
  )
}

function ExtraRouteProbe() {
  const location = useLocation()

  return (
    <div
      data-testid="extra-route"
      data-route-state={JSON.stringify(location.state ?? null)}
    />
  )
}

function renderWithProviders(node: ReactNode, theme: 'light' | 'dark' = 'light') {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider initialLanguage="pl">
        <ThemeProvider initialTheme={theme}>
          <MemoryRouter initialEntries={['/tasks/order-1/workflow/start-work']}>
            <Routes>
              <Route path="/tasks/:orderId/workflow/start-work" element={node} />
              <Route path="/tasks/:orderId/workflow/start-work/slot/:slotId" element={<SlotRouteProbe />} />
              <Route path="/tasks/:orderId/workflow/start-work/extra/:entryId" element={<ExtraRouteProbe />} />
              <Route path="/tasks/:orderId" element={<div data-testid="details-route" />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('TaskWorkflowStartWorkPage', () => {
  afterEach(() => {
    useTaskWorkflowMock.mockReset()
  })

  test('shows the 3 required placeholders and keeps submit disabled before enough photos are ready', () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    expect(screen.getByRole('heading', { name: 'Start prac' })).toBeInTheDocument()
    expect(screen.getByText('Teraz zrób zdjęcie')).toBeInTheDocument()
    expect(screen.getByText('0 z 3 zdjęć gotowe')).toBeInTheDocument()
    expect(screen.getAllByText('Miejsce pracy')).toHaveLength(2)
    expect(screen.getByText('Główny element')).toBeInTheDocument()
    expect(screen.getByText('Otoczenie / dojście')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-start-work-primary-action')).toHaveTextContent('Zrób zdjęcie: Miejsce pracy')
    expect(screen.queryByTestId('pwa-start-work-add-photo')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wyślij do zatwierdzenia' })).not.toBeInTheDocument()
  })

  test('opens the first missing required slot from the sticky primary CTA', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-primary-action'))

    await waitFor(() => expect(screen.getByTestId('slot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('slot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      startWorkFlowMode: 'guided-required',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('opens a manually clicked missing required slot with immediate camera auto-open state', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-slot-worksite'))

    await waitFor(() => expect(screen.getByTestId('slot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('slot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      startWorkFlowMode: 'manual-edit',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('does not render a separate resume button even when editor state exists', () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      session: {
        ...createWorkflowValue().session,
        editor: {
          targetType: 'slot',
          targetId: 'worksite',
          phase: 'review',
        },
      },
      editor: {
        targetType: 'slot',
        targetId: 'worksite',
        phase: 'review',
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    expect(screen.queryByTestId('pwa-start-work-resume-action')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-start-work-primary-action')).toHaveTextContent('Zrób zdjęcie: Miejsce pracy')
  })

  test('shows the correction label together with the rejection note', () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...createWorkflowValue().startWork,
        state: 'correction',
        lastDecisionNote: 'Dodaj wyraźne ujęcie punktu demontażu.',
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    expect(screen.getByText('Do poprawy')).toBeInTheDocument()
    expect(screen.getByText('Dodaj wyraźne ujęcie punktu demontażu.')).toBeInTheDocument()
  })

  test('retries failed photo sync from the summary banner', () => {
    const retryFailedPhotoSyncMock = vi.fn()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      retryFailedPhotoSync: retryFailedPhotoSyncMock,
      startWork: {
        ...createWorkflowValue().startWork,
        syncSummaryLabel: 'Nie udało się wysłać zdjęć',
        syncSummaryTone: 'error',
        photoSyncRetryLabel: 'Spróbuj ponownie',
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))

    expect(retryFailedPhotoSyncMock).toHaveBeenCalledTimes(1)
  })

  test('retries failed submit from the summary banner', () => {
    const retryFailedSubmitMock = vi.fn()
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      retryFailedSubmit: retryFailedSubmitMock,
      startWork: {
        ...createWorkflowValue().startWork,
        syncSummaryLabel: 'Nie udało się wysłać zdjęć',
        syncSummaryTone: 'error',
        submitRetryLabel: 'Spróbuj ponownie',
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))

    expect(retryFailedSubmitMock).toHaveBeenCalledTimes(1)
  })

  test('opens an existing extra photo on its canonical extra route', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...createWorkflowValue().startWork,
        extraCount: 1,
        extras: [
          {
            entryId: 'extra:test-1',
            mediaId: 'media-extra-1',
            clientMediaId: 'start-work-extra-local-1',
            slotId: 'extra',
            replaceTargetMediaId: 'media-extra-1',
            blobKey: null,
            previewUrl: '/preview/extra-1',
            contentType: 'image/jpeg',
            alt: 'Dodatkowe zdjęcie 1',
            mainTag: { kind: 'preset', value: 'ryzyko' },
            additionalTags: [],
            syncState: 'synced',
            syncError: null,
          },
        ],
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-extra-extra:test-1'))

    await waitFor(() => expect(screen.getByTestId('extra-route')).toBeInTheDocument())
  })

  test('renders extras as a separate optional block with a secondary full-width CTA', () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    expect(screen.getByText('Dodatkowe zdjęcia (opcjonalne)')).toBeInTheDocument()
    expect(screen.getByText('Dodaj je tylko wtedy, gdy chcesz pokazać ryzyko, dojście albo niestandardowy kontekst miejsca.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-start-work-add-extra')).toHaveTextContent('Dodaj dodatkowe zdjęcie')
  })

  test('keeps the start work screen readable in light and dark theme', () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    const { unmount } = renderWithProviders(<TaskWorkflowStartWorkPage />, 'light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(screen.getByTestId('pwa-start-work-primary-action')).toBeInTheDocument()

    unmount()

    renderWithProviders(<TaskWorkflowStartWorkPage />, 'dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.getByTestId('pwa-start-work-primary-action')).toBeInTheDocument()
  })

  test('opens a new extra photo route with immediate camera auto-open state', async () => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-add-extra'))

    await waitFor(() => expect(screen.getByTestId('extra-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('extra-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      startWorkFlowMode: 'manual-edit',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('shows submit as the only primary action when all required photos are ready', async () => {
    const queueSubmitMock = vi.fn().mockResolvedValue(undefined)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      queueSubmit: queueSubmitMock,
      startWork: {
        ...createWorkflowValue().startWork,
        requiredCompleted: 3,
        canSubmit: true,
        requiredSlots: [
          { slotId: 'worksite', label: 'Miejsce pracy', helper: 'Pokaż miejsce i warunki startowe.', status: 'done', photo: null },
          { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż to, co będzie demontowane.', status: 'done', photo: null },
          { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście i najbliższe otoczenie.', status: 'done', photo: null },
        ],
        nextRequiredSlotId: null,
        nextRequiredSlotLabel: null,
        nextRequiredSlotHelper: null,
        primaryAction: {
          kind: 'submit',
          label: 'Wyślij do zatwierdzenia',
          slotId: null,
          enabled: true,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    fireEvent.click(screen.getByTestId('pwa-start-work-primary-action'))

    await waitFor(() => expect(queueSubmitMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Teraz zrób zdjęcie')).not.toBeInTheDocument()
  })

  test.each([
    ['waiting'],
    ['approved'],
  ])('returns to order details when Start prac is %s and no longer editable', async (state) => {
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue({
      startWork: {
        ...createWorkflowValue().startWork,
        state,
        canEdit: false,
        requiredSlots: [
          {
            slotId: 'worksite',
            label: 'Miejsce pracy',
            helper: 'Pokaż miejsce i warunki startowe.',
            status: 'done',
            photo: {
              entryId: 'slot:worksite',
              mediaId: 'media-1',
              clientMediaId: 'start-work-worksite-seeded',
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
            },
          },
          { slotId: 'main-element', label: 'Główny element', helper: 'Pokaż to, co będzie demontowane.', status: 'current', photo: null },
          { slotId: 'surroundings', label: 'Otoczenie / dojście', helper: 'Pokaż dojście i najbliższe otoczenie.', status: 'pending', photo: null },
        ],
        primaryAction: {
          kind: 'none',
          label: '',
          slotId: null,
          enabled: false,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    await waitFor(() => expect(screen.getByTestId('details-route')).toBeInTheDocument())
  })

  test('returns to order details when the submitted step is already waiting for approval', async () => {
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

    renderWithProviders(<TaskWorkflowStartWorkPage />)

    await waitFor(() => expect(screen.getByTestId('details-route')).toBeInTheDocument())
  })
})
