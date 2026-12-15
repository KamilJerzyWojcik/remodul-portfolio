import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../../auth/AuthContext'
import { TaskWorkflowAfterPage } from './TaskWorkflowAfterPage'

const useAfterWorkflowMock = vi.fn()

vi.mock('./useAfterWorkflow', () => ({
  useAfterWorkflow: () => useAfterWorkflowMock(),
}))

vi.mock('./useWorkflowPhotoPreviews', () => ({
  useWorkflowPhotoPreviews: () => ({}),
}))

function createAuthValue(): AuthContextValue {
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
  }
}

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
    saveAfterWorkEditorDraft: vi.fn(),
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

function SlotRouteProbe() {
  const location = useLocation()

  return (
    <div
      data-testid="after-slot-route"
      data-route-state={JSON.stringify(location.state ?? null)}
    />
  )
}

function ExtraRouteProbe() {
  const location = useLocation()

  return (
    <div
      data-testid="after-extra-route"
      data-route-state={JSON.stringify(location.state ?? null)}
    />
  )
}

function CompletedRouteProbe() {
  return <div data-testid="after-completed-route" />
}

function FinalizeRouteProbe() {
  return <div data-testid="after-finalize-route" />
}

function renderWithProviders(node: ReactNode, theme: 'light' | 'dark' = 'light') {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider initialLanguage="pl">
        <ThemeProvider initialTheme={theme}>
          <MemoryRouter initialEntries={['/tasks/order-1/workflow/after']}>
            <Routes>
              <Route path="/tasks/:orderId/workflow/after" element={node} />
              <Route path="/tasks/:orderId/workflow/after/completed" element={<CompletedRouteProbe />} />
              <Route path="/tasks/:orderId/workflow/after/finalize" element={<FinalizeRouteProbe />} />
              <Route path="/tasks/:orderId/workflow/after/slot/:slotId" element={<SlotRouteProbe />} />
              <Route path="/tasks/:orderId/workflow/after/extra/:entryId" element={<ExtraRouteProbe />} />
              <Route path="/tasks/:orderId" element={<div data-testid="details-route" />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('TaskWorkflowAfterPage', () => {
  afterEach(() => {
    useAfterWorkflowMock.mockReset()
  })

  test('shows the 2 required post-demolition photo slots before submit', () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowAfterPage />)

    expect(screen.getByRole('heading', { name: 'Stan po demontażu' })).toBeInTheDocument()
    expect(screen.getByText('0 z 2 zdjęcia gotowe')).toBeInTheDocument()
    expect(screen.getAllByText('Lokal po demontażu')).toHaveLength(2)
    expect(screen.getByText('Miejsce po pracach')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-after-work-primary-action')).toHaveTextContent('Zrób zdjęcie: Lokal po demontażu')
    expect(screen.queryByRole('button', { name: 'Wyślij do akceptacji' })).not.toBeInTheDocument()
  })

  test('opens the first missing after slot from the sticky CTA', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowAfterPage />)

    fireEvent.click(screen.getByTestId('pwa-after-work-primary-action'))

    await waitFor(() => expect(screen.getByTestId('after-slot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('after-slot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      afterWorkFlowMode: 'guided-required',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('opens a manually clicked missing after slot with immediate camera auto-open state', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowAfterPage />)

    fireEvent.click(screen.getByTestId('pwa-after-work-slot-room-after-demolition'))

    await waitFor(() => expect(screen.getByTestId('after-slot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('after-slot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      afterWorkFlowMode: 'manual-edit',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('queues submit only when both required photos are ready', async () => {
    const queueSubmitMock = vi.fn().mockResolvedValue(undefined)
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      queueSubmit: queueSubmitMock,
      afterWork: {
        ...createWorkflowValue().afterWork,
        requiredCompleted: 2,
        canSubmit: true,
        requiredSlots: [
          { slotId: 'room-after-demolition', label: 'Lokal po demontażu', helper: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.', status: 'done', photo: null },
          { slotId: 'work-area-after', label: 'Miejsce po pracach', helper: 'Pokaż miejsce prac po demontażu i uporządkowaniu.', status: 'done', photo: null },
        ],
        nextRequiredSlotId: null,
        nextRequiredSlotLabel: null,
        nextRequiredSlotHelper: null,
        primaryAction: {
          kind: 'submit',
          label: 'Wyślij do akceptacji',
          slotId: null,
          enabled: true,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowAfterPage />)

    fireEvent.click(screen.getByTestId('pwa-after-work-primary-action'))

    await waitFor(() => expect(queueSubmitMock).toHaveBeenCalledTimes(1))
  })

  test('does not render protected API preview URLs directly while hydrated preview is loading', () => {
    const protectedPreviewUrl = '/api/orders-v2/orders/order-1/foreman-media/media-after-1/preview'
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      afterWork: {
        ...createWorkflowValue().afterWork,
        requiredCompleted: 1,
        requiredSlots: [
          {
            slotId: 'room-after-demolition',
            label: 'Lokal po demontażu',
            helper: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.',
            status: 'done',
            photo: {
              entryId: 'slot:room-after-demolition',
              mediaId: 'media-after-1',
              clientMediaId: 'after-local-1',
              slotId: 'room-after-demolition',
              replaceTargetMediaId: 'media-after-1',
              blobKey: null,
              previewUrl: protectedPreviewUrl,
              contentType: 'image/png',
              alt: 'Lokal po demontażu',
              mainTag: { kind: 'preset', value: 'Lokal po demontażu' },
              additionalTags: [],
              syncState: 'synced',
              syncError: null,
            },
          },
          { slotId: 'work-area-after', label: 'Miejsce po pracach', helper: 'Pokaż miejsce prac po demontażu i uporządkowaniu.', status: 'current', photo: null },
        ],
      },
    }))

    renderWithProviders(<TaskWorkflowAfterPage />)

    expect(document.querySelector(`img[src="${protectedPreviewUrl}"]`)).not.toBeInTheDocument()
  })

  test('keeps approved step 3 readonly and opens finalization from the sticky CTA', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      afterWork: {
        ...createWorkflowValue().afterWork,
        state: 'approved',
        canEdit: false,
        primaryAction: {
          kind: 'finalize',
          label: 'Zakończ zlecenie',
          slotId: null,
          enabled: true,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowAfterPage />)

    expect(screen.getByTestId('pwa-after-work-approved-panel')).toHaveTextContent('Krok 3 zaakceptowany')
    expect(screen.getByTestId('pwa-after-work-approved-panel')).toHaveTextContent('To ostatni krok. Możesz zakończyć zlecenie.')
    expect(screen.getByTestId('pwa-after-work-slot-room-after-demolition')).toBeDisabled()
    expect(screen.getByTestId('pwa-after-work-primary-action')).toHaveTextContent('Zakończ zlecenie')

    fireEvent.click(screen.getByTestId('pwa-after-work-primary-action'))

    await waitFor(() => expect(screen.getByTestId('after-finalize-route')).toBeInTheDocument())
  })

  test('returns to order details when after-work is waiting for approval', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      afterWork: {
        ...createWorkflowValue().afterWork,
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

    renderWithProviders(<TaskWorkflowAfterPage />)

    await waitFor(() => expect(screen.getByTestId('details-route')).toBeInTheDocument())
  })

  test('redirects a completed after-work workflow to the success screen', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      afterWork: {
        ...createWorkflowValue().afterWork,
        state: 'completed',
        canEdit: false,
        primaryAction: {
          kind: 'none',
          label: '',
          slotId: null,
          enabled: false,
        },
      },
    }))

    renderWithProviders(<TaskWorkflowAfterPage />)

    await waitFor(() => expect(screen.getByTestId('after-completed-route')).toBeInTheDocument())
  })

  test('keeps the after-work screen readable in light and dark theme', () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())

    const { unmount } = renderWithProviders(<TaskWorkflowAfterPage />, 'light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(screen.getByTestId('pwa-after-work-primary-action')).toBeInTheDocument()

    unmount()

    renderWithProviders(<TaskWorkflowAfterPage />, 'dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.getByTestId('pwa-after-work-primary-action')).toBeInTheDocument()
  })

  test('opens a new extra after-work photo route with immediate camera auto-open state', async () => {
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskWorkflowAfterPage />)

    fireEvent.click(screen.getByTestId('pwa-after-work-add-extra'))

    await waitFor(() => expect(screen.getByTestId('after-extra-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('after-extra-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      afterWorkFlowMode: 'manual-edit',
      workflowPhotoAutoOpenCamera: true,
    })
  })
})
