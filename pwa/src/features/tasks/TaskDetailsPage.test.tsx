import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { ApiError } from '../../shared/api/apiClient'
import { TaskDetailsPage } from './TaskDetailsPage'

const usePwaTasksRuntimeMock = vi.fn()
const useTaskWorkflowMock = vi.fn()
const downloadForemanMediaPreviewMock = vi.fn()

vi.mock('./PwaTasksRuntimeContext', () => ({
  usePwaTasksRuntime: () => usePwaTasksRuntimeMock(),
}))

vi.mock('./workflow/useTaskWorkflow', () => ({
  useTaskWorkflow: () => useTaskWorkflowMock(),
}))

vi.mock('./workflow/workflowApi', () => ({
  downloadForemanMediaPreview: (...args: unknown[]) => downloadForemanMediaPreviewMock(...args),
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

function createRuntimeValue(overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [
      {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0001',
        orderType: 'Demontaz',
        executionDate: '2026-04-09',
        location: 'Warszawa, ul. Prosta 1',
      },
    ],
    details: {
      'order-1': {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0001',
        orderType: 'Demontaz',
        executionDate: '2026-04-09',
        location: 'Warszawa, ul. Prosta 1',
        partnerName: 'Anna Partner',
        partnerPhone: '+48 700 123 456',
      },
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    retainCompletedTaskDetail: vi.fn(),
    ...overrides,
  }
}

function createWorkflowValue(overrides: Record<string, unknown> = {}) {
  return {
    workflow: null,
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
      ctaHref: '/tasks/order-1/workflow/start-work',
      waiting: false,
      progressLabel: '0/3 zdjęcia gotowe',
      activePhotos: [],
      steps: [
        { id: 'k1', label: 'Start prac', status: 'current' },
        { id: 'k2', label: 'Demontaż', status: 'locked' },
        { id: 'k3', label: 'Zakończenie', status: 'locked' },
      ],
    },
    refreshWorkflow: vi.fn(),
    ...overrides,
  }
}

function RouteStateProbe({ testId }: { testId: string }) {
  const location = useLocation()

  return <div data-testid={testId} data-route-state={JSON.stringify(location.state)} />
}

function renderWithProviders(node: ReactNode, options?: { authValue?: AuthContextValue; initialEntry?: string }) {
  return render(
    <AuthContext.Provider value={options?.authValue ?? createAuthValue()}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={[options?.initialEntry ?? '/tasks/order-1']}>
            <Routes>
              <Route path="/tasks/:orderId" element={node} />
              <Route path="/tasks" element={<div data-testid="tasks-list-route" />} />
              <Route path="/tasks/:orderId/workflow/start-work" element={<div data-testid="workflow-route" />} />
              <Route path="/tasks/:orderId/workflow/start-work/slot/:slotId" element={<RouteStateProbe testId="slot-route" />} />
              <Route path="/tasks/:orderId/workflow/start-work/extra/:entryId" element={<div data-testid="extra-route" />} />
              <Route path="/tasks/:orderId/workflow/after" element={<div data-testid="after-route" />} />
              <Route path="/tasks/:orderId/workflow/after/finalize" element={<div data-testid="after-finalize-route" />} />
              <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
              <Route path="/tasks/:orderId/workflow/during/object/:objectId" element={<div data-testid="during-object-route" />} />
              <Route path="/tasks/:orderId/workflow/during/cro" element={<div data-testid="during-cro-route" />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('TaskDetailsPage', () => {
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL

  beforeEach(() => {
    downloadForemanMediaPreviewMock.mockReset()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:workflow-preview'),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
  })

  afterEach(() => {
    usePwaTasksRuntimeMock.mockReset()
    useTaskWorkflowMock.mockReset()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: originalCreateObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: originalRevokeObjectURL,
    })
  })

  test('renders the saved task detail with its primary field actions', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    expect(screen.getByText('Demontaż')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-address-link')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-partner-phone-link')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveTextContent('Zacznij')
    expect(screen.getAllByTestId('pwa-task-workflow-step')).toHaveLength(1)
    expect(screen.queryByText('Zakończenie')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-call-action')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
  })

  test('keeps a saved task detail usable offline with a work-preserved notice', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        syncState: 'offline',
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-details-page')).toBeInTheDocument()
    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-sync-status-banner')).toHaveTextContent('Jesteś offline')
    expect(screen.getByTestId('pwa-sync-status-banner')).toHaveTextContent(
      'Możesz kontynuować pracę. Wyślemy dane po odzyskaniu połączenia.',
    )
    expect(screen.getByTestId('pwa-task-workflow-action')).toBeInTheDocument()
  })

  test('shows stale realtime data notice on a saved detail and refreshes only that detail', () => {
    const refreshTaskDetails = vi.fn()
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        syncState: 'error',
        refreshTaskDetails,
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-realtime-stale-data-notice')).toHaveTextContent('Nie udało się pobrać nowych danych')

    fireEvent.click(screen.getByTestId('pwa-realtime-stale-data-refresh'))

    expect(refreshTaskDetails).toHaveBeenCalledWith('order-1')
  })

  test('moves from loading to ready detail without crashing on hook order changes', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let runtime = createRuntimeValue({
      isHydrated: false,
      hasOfflineSnapshot: false,
      details: {},
      syncState: 'preparing',
    })

    usePwaTasksRuntimeMock.mockImplementation(() => runtime)
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    const view = renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-details-page')).toBeInTheDocument()

    runtime = createRuntimeValue()

    expect(() => {
      view.rerender(
        <AuthContext.Provider value={createAuthValue()}>
          <I18nProvider>
            <ThemeProvider>
              <MemoryRouter initialEntries={['/tasks/order-1']}>
                <Routes>
                  <Route path="/tasks/:orderId" element={<TaskDetailsPage />} />
                  <Route path="/tasks" element={<div data-testid="tasks-list-route" />} />
                </Routes>
              </MemoryRouter>
            </ThemeProvider>
          </I18nProvider>
        </AuthContext.Provider>,
      )
    }).not.toThrow()

    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    consoleErrorSpy.mockRestore()
  })

  test('keeps detail CTA on the Start prac screen even when local editor state points to a slot route', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          ctaLabel: 'Kontynuuj',
          stepHref: '/tasks/order-1/workflow/start-work',
          ctaHref: '/tasks/order-1/workflow/start-work',
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveTextContent('Kontynuuj')
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks/order-1/workflow/start-work')
  })

  test('navigates to the Start prac screen when the workflow card is clicked', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />)

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.getByTestId('workflow-route')).toBeInTheDocument()
  })

  test('passes guided camera auto-open state when the bottom workflow CTA opens the first Start prac slot', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          ctaLabel: 'Zacznij',
          stepHref: '/tasks/order-1/workflow/start-work',
          ctaHref: '/tasks/order-1/workflow/start-work/slot/worksite',
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    fireEvent.click(screen.getByTestId('pwa-task-workflow-action'))

    const slotRoute = screen.getByTestId('slot-route')
    expect(JSON.parse(slotRoute.getAttribute('data-route-state') ?? 'null')).toEqual({
      startWorkFlowMode: 'guided-required',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('leaves task detail back navigation to the shared PWA shell', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    render(
      <AuthContext.Provider value={createAuthValue()}>
        <I18nProvider>
          <ThemeProvider>
            <MemoryRouter
              initialEntries={['/tasks/order-1/workflow/start-work', '/tasks/order-1']}
              initialIndex={1}
            >
              <Routes>
                <Route path="/tasks/:orderId" element={<TaskDetailsPage />} />
                <Route path="/tasks" element={<div data-testid="tasks-list-route" />} />
                <Route path="/tasks/:orderId/workflow/start-work" element={<div data-testid="workflow-route" />} />
              </Routes>
            </MemoryRouter>
          </ThemeProvider>
        </I18nProvider>
      </AuthContext.Provider>,
    )

    expect(screen.queryByTestId('pwa-task-details-back')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tasks-list-route')).not.toBeInTheDocument()
    expect(screen.queryByTestId('workflow-route')).not.toBeInTheDocument()
  })

  test('does not deep-link from task detail into the editor route when local editor state exists', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          ctaLabel: 'Kontynuuj',
          stepHref: '/tasks/order-1/workflow/start-work',
          ctaHref: '/tasks/order-1/workflow/start-work',
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.getByTestId('workflow-route')).toBeInTheDocument()
    expect(screen.queryByTestId('slot-route')).not.toBeInTheDocument()
    expect(screen.queryByTestId('extra-route')).not.toBeInTheDocument()
  })

  test('shows the workflow card in correction mode after rejection', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'Do poprawy',
          statusTone: 'warning',
          helperText: 'Zdjęcia odrzucone. Popraw paczkę i wyślij ją ponownie.',
          decisionNote: 'Dodaj wyraźne ujęcie punktu demontażu.',
          ctaLabel: 'Popraw',
          ctaHref: '/tasks/order-1/workflow/start-work',
          progressLabel: '3/3 zdjęcia gotowe',
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByText('Do poprawy')).toBeInTheDocument()
    expect(screen.getByText('Dodaj wyraźne ujęcie punktu demontażu.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveTextContent('Popraw')
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks/order-1/workflow/start-work')

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.getByTestId('workflow-route')).toBeInTheDocument()
    expect(screen.queryByTestId('slot-route')).not.toBeInTheDocument()
    expect(screen.queryByTestId('extra-route')).not.toBeInTheDocument()
  })

  test('locks the workflow action while waiting for approval', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'Oczekiwanie na akceptację',
          statusTone: 'waiting',
          helperText: 'Zdjęcia wysłane. Damy znać, gdy będzie można iść dalej.',
          ctaLabel: 'Oczekiwanie na akceptację',
          ctaDisabled: true,
          waiting: true,
          progressLabel: '3/3 zdjęcia gotowe',
          activePhotos: [],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByRole('heading', { name: 'Oczekiwanie na akceptację' })).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-workflow-action')).toBeDisabled()
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveTextContent('Oczekiwanie na akceptację')
    expect(screen.queryAllByTestId('pwa-task-workflow-thumb')).toHaveLength(0)

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.queryByTestId('workflow-route')).not.toBeInTheDocument()
  })

  test('shows a retry action on the order detail when submit ended in error', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          syncStatusLabel: 'Nie udało się wysłać zdjęć',
          syncStatusTone: 'error',
          retrySubmitLabel: 'Spróbuj ponownie',
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByText('Nie udało się wysłać zdjęć')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-workflow-retry')).toHaveTextContent('Spróbuj ponownie')
  })

  test('does not show a synced badge on the order detail for a server-backed draft', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          ctaLabel: 'Kontynuuj',
          progressLabel: '1/3 zdjęcia gotowe',
          syncStatusLabel: null,
          syncStatusTone: null,
          activePhotos: [
            { mediaId: 'media-1', previewUrl: '/preview/1', alt: 'Miejsce pracy' },
          ],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.queryByText('Wszystko zapisane')).not.toBeInTheDocument()
    expect(screen.queryByText('Zdjęcia zapisane na serwerze')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('pwa-task-workflow-thumb')).toHaveLength(0)
  })

  test('keeps task detail photo-less when workflow moved to Demontaż', () => {
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'W trakcie pracy',
          helperText: 'Uzupełnij obiekty i CRO.',
          ctaLabel: 'Kontynuuj',
          stepHref: '/tasks/order-1/workflow/during',
          ctaHref: '/tasks/order-1/workflow/during',
          activePhotos: [
            { mediaId: 'before-1', previewUrl: '/before-1.jpg', alt: 'Start prac', contentType: 'image/jpeg' },
          ],
          steps: [
            { id: 'k1', label: 'Start prac', status: 'done' },
            { id: 'k2', label: 'Demontaż', status: 'current' },
            { id: 'k3', label: 'Zakończenie', status: 'locked' },
          ],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks/order-1/workflow/during')
    expect(screen.queryAllByTestId('pwa-task-workflow-thumb')).toHaveLength(0)
  })

  test('keeps the last completed workflow step visible and sends the user back to the list after completion', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'Zlecenie zakończone',
          statusTone: 'done',
          helperText: 'To zlecenie zostało zakończone. Wróć do listy, aby przejść dalej.',
          ctaLabel: 'Wróć do listy',
          stepHref: '/tasks',
          ctaHref: '/tasks',
          steps: [
            { id: 'k1', label: 'Start prac', status: 'done' },
            { id: 'k2', label: 'Demontaż', status: 'done' },
            { id: 'k3', label: 'Stan po demontażu', status: 'done' },
          ],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks')
    expect(screen.getAllByTestId('pwa-task-workflow-step')).toHaveLength(1)
    expect(screen.getByText('Stan po demontażu')).toBeInTheDocument()
    expect(screen.queryByText('Start prac')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.getByTestId('tasks-list-route')).toBeInTheDocument()
  })

  test('renders a retained completed detail even when it is no longer in the active task list', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue({
      tasks: [],
      details: {
        'order-1': {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0001',
          orderType: 'Demontaz',
          executionDate: '2026-04-09',
          location: 'Warszawa, ul. Prosta 1',
          partnerName: 'Anna Partner',
          partnerPhone: '+48 700 123 456',
        },
      },
    }))
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'Zlecenie zakończone',
          statusTone: 'done',
          helperText: 'To zlecenie zostało zakończone. Wróć do listy, aby przejść dalej.',
          ctaLabel: 'Wróć do listy',
          stepHref: '/tasks',
          ctaHref: '/tasks',
          steps: [
            { id: 'k1', label: 'Start prac', status: 'done' },
            { id: 'k2', label: 'Demontaż', status: 'done' },
            { id: 'k3', label: 'Stan po demontażu', status: 'done' },
          ],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.queryByText('To zadanie nie jest już dostępne')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-task-workflow-card')).toHaveTextContent('Zlecenie zakończone')
    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks')
  })

  test('uses ctaHref for finalize while keeping card navigation on the readonly step 3 screen', () => {
    downloadForemanMediaPreviewMock.mockResolvedValue({
      blob: new Blob(['preview'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          statusLabel: 'W trakcie pracy',
          statusTone: 'ready',
          helperText: 'Stan po demontażu został zaakceptowany. Możesz zakończyć zlecenie.',
          ctaLabel: 'Zakończ zlecenie',
          stepHref: '/tasks/order-1/workflow/after',
          ctaHref: '/tasks/order-1/workflow/after/finalize',
          steps: [
            { id: 'k1', label: 'Start prac', status: 'done' },
            { id: 'k2', label: 'Demontaż', status: 'done' },
            { id: 'k3', label: 'Stan po demontażu', status: 'done' },
          ],
        },
      }),
    )

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', '/tasks/order-1/workflow/after/finalize')

    fireEvent.click(screen.getByTestId('pwa-task-workflow-card'))

    expect(screen.getByTestId('after-route')).toBeInTheDocument()
    expect(screen.queryByTestId('after-finalize-route')).not.toBeInTheDocument()
  })

  test('renders a dedicated offline explanation when the detail was not saved locally yet', () => {
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        syncState: 'offline',
        details: {},
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />)

    expect(screen.getByText('Szczegóły tego zadania nie są jeszcze zapisane offline')).toBeInTheDocument()
    expect(screen.getByText('Wróć do listy')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-task-navigate-action')).not.toBeInTheDocument()
  })

  test('shows session retry when auth is only cached and the detail has no offline snapshot yet', () => {
    const retrySessionCheck = vi.fn()

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        hasOfflineSnapshot: false,
        tasks: [],
        details: {},
        syncState: 'preparing',
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(
      <TaskDetailsPage />,
      {
        authValue: createAuthValue({
          sessionTrust: 'cached',
          retrySessionCheck,
        }),
      },
    )

    expect(screen.getByText('Nie udało się odnowić sesji')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
    expect(screen.queryByText('To zadanie nie jest już dostępne')).not.toBeInTheDocument()

    screen.getByRole('button', { name: 'Spróbuj ponownie' }).click()

    expect(retrySessionCheck).toHaveBeenCalledTimes(1)
  })

  test('shows a retry state instead of unavailable when the first detail sync fails transiently', () => {
    const refreshTasks = vi.fn()

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [],
        details: {},
        syncState: 'error',
        refreshTasks,
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />, { initialEntry: '/tasks/order-missing' })

    expect(screen.getByTestId('pwa-task-details-error')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
    expect(screen.queryByText('To zadanie nie jest już dostępne')).not.toBeInTheDocument()

    screen.getByTestId('pwa-task-details-retry').click()

    expect(refreshTasks).toHaveBeenCalledTimes(1)
  })

  test('keeps unavailable for a missing task after a successful sync confirms it is gone', () => {
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [],
        details: {},
        syncState: 'synced',
      }),
    )
    useTaskWorkflowMock.mockReturnValue(createWorkflowValue())

    renderWithProviders(<TaskDetailsPage />, { initialEntry: '/tasks/order-missing' })

    expect(screen.getByText('To zadanie nie jest już dostępne')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-task-details-error')).not.toBeInTheDocument()
  })

  test('escalates session loss from preview downloads through the task detail consumer', async () => {
    const handleConfirmedSessionLoss = vi.fn()

    downloadForemanMediaPreviewMock.mockRejectedValue(
      new ApiError('Auth invalid', 401, 'AUTH_INVALID'),
    )
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue())
    useTaskWorkflowMock.mockReturnValue(
      createWorkflowValue({
        presentation: {
          ...createWorkflowValue().presentation,
          activePhotos: [
            { mediaId: 'media-1', previewUrl: '/preview/1', alt: 'Miejsce pracy' },
          ],
        },
      }),
    )

    renderWithProviders(
      <TaskDetailsPage />,
      { authValue: createAuthValue({ handleConfirmedSessionLoss }) },
    )

    await waitFor(() => expect(handleConfirmedSessionLoss).toHaveBeenCalledWith('generic'))
  })
})
