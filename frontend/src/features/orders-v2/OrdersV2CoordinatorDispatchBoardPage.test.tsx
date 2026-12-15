import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../../i18n/I18nProvider'
import { OrdersV2CoordinatorDispatchBoardPage } from './OrdersV2CoordinatorDispatchBoardPage'
import type {
  OrdersV2CoordinatorPlannerItem,
  OrdersV2CoordinatorTimeline,
  OrdersV2State,
  OrdersV2Worker,
} from './ordersV2Api'
import {
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  listOrderV2CoordinatorBoard,
  listWorkers,
} from './ordersV2Api'

const responsiveMocks = vi.hoisted(() => ({
  isMobile: false,
}))

const realtimeMocks = vi.hoisted(() => ({
  handler: null as null | ((event: { orderId: string; changeKind: string }) => void),
  startActorInbox: vi.fn(),
  stop: vi.fn(),
}))

vi.mock('../../hooks/useMediaQuery', () => ({
  useIsMobile: () => responsiveMocks.isMobile,
}))

vi.mock('./realtime/ordersV2Realtime', () => ({
  createOrdersV2RealtimeConnection: () => ({
    startActorInbox: realtimeMocks.startActorInbox.mockImplementation(async (handler: (event: { orderId: string; changeKind: string }) => void) => {
      realtimeMocks.handler = handler
    }),
    stop: realtimeMocks.stop.mockResolvedValue(undefined),
  }),
}))

vi.mock('./ordersV2Api', async () => {
  const actual = await vi.importActual<typeof import('./ordersV2Api')>('./ordersV2Api')
  return {
    ...actual,
    getOrderV2: vi.fn(),
    getOrderV2CoordinatorTimeline: vi.fn(),
    listOrderV2CoordinatorBoard: vi.fn(),
    listWorkers: vi.fn(),
  }
})

const getOrderMock = vi.mocked(getOrderV2)
const getTimelineMock = vi.mocked(getOrderV2CoordinatorTimeline)
const listBoardMock = vi.mocked(listOrderV2CoordinatorBoard)
const listWorkersMock = vi.mocked(listWorkers)

function makeWorker(index: number): OrdersV2Worker {
  return {
    workerId: `worker-${index}`,
    subcontractorId: null,
    firstName: 'Brygadzista',
    lastName: String(index),
    phone: `50000000${index}`,
    email: `foreman-${index}@example.com`,
    isActive: true,
  }
}

function makeItem(overrides: Partial<OrdersV2CoordinatorPlannerItem>): OrdersV2CoordinatorPlannerItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-05-13',
    locationLabel: 'Warszawa, Prosta 1',
    timeWindowLabel: '08:00',
    plannerBadge: 'Complete',
    plannerHint: '',
    isToday: false,
    laneKind: 'foreman',
    laneId: 'worker-1',
    lanePrimaryLabel: 'Brygadzista 1',
    laneSecondaryLabel: 'Wlasna ekipa',
    foremanLabel: 'Brygadzista 1',
    subcontractorLabel: null,
    subcontractorAssigned: false,
    crewStatus: 'Completed',
    ...overrides,
  }
}

function makeBoardItems(): OrdersV2CoordinatorPlannerItem[] {
  const items: OrdersV2CoordinatorPlannerItem[] = []
  for (let index = 0; index < 150; index += 1) {
    const day = 13 + (index % 14)
    const workerIndex = (index % 10) + 1
    items.push(makeItem({
      orderId: `order-${index}`,
      orderNumber: `ZLV2-${String(index).padStart(3, '0')}`,
      executionDate: `2026-05-${String(day).padStart(2, '0')}`,
      laneId: `worker-${workerIndex}`,
      lanePrimaryLabel: `Brygadzista ${workerIndex}`,
      foremanLabel: `Brygadzista ${workerIndex}`,
      locationLabel: `Miasto ${index}`,
      timeWindowLabel: index % 2 === 0 ? '08:00' : null,
    }))
  }

  return [
    ...items,
    ...Array.from({ length: 8 }, (_, index) => makeItem({
      orderId: `overflow-${index}`,
      orderNumber: `OV-${index}`,
      executionDate: '2026-05-13',
      laneId: 'worker-1',
      lanePrimaryLabel: 'Brygadzista 1',
      foremanLabel: 'Brygadzista 1',
    })),
    makeItem({
      orderId: 'order-work-documentation',
      orderNumber: 'ZLV2-P',
      plannerBadge: 'WorkDocumentations',
      laneId: 'worker-1',
      lanePrimaryLabel: 'Brygadzista 1',
      foremanLabel: 'Brygadzista 1',
      locationLabel: 'Krakow, Rynek 1',
    }),
    makeItem({
      orderId: 'order-invoice',
      orderNumber: 'ZLV2-I',
      plannerBadge: 'Invoices',
      laneId: 'worker-1',
      lanePrimaryLabel: 'Brygadzista 1',
      foremanLabel: 'Brygadzista 1',
      locationLabel: 'Lodz, Faktury 1',
    }),
    makeItem({
      orderId: 'order-completed',
      orderNumber: 'ZLV2-Z',
      plannerBadge: 'Completed',
      laneId: 'worker-1',
      lanePrimaryLabel: 'Brygadzista 1',
      foremanLabel: 'Brygadzista 1',
      locationLabel: 'Poznan, Zakonczona 1',
    }),
    makeItem({
      orderId: 'order-unassigned',
      orderNumber: 'ZLV2-U',
      plannerBadge: 'ReadyToStartExecution',
      laneKind: 'unassigned',
      laneId: 'unassigned',
      lanePrimaryLabel: 'Nieobsadzone',
      laneSecondaryLabel: '',
      foremanLabel: null,
      crewStatus: null,
    }),
    makeItem({
      orderId: 'order-missing',
      orderNumber: 'ZLV2-M',
      plannerBadge: 'MissingDetails',
      executionDate: '2026-05-14',
    }),
  ]
}

function makeOrderState(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-work-documentation',
    orderNumber: 'ZLV2-P',
    executionDate: '2026-05-13',
    location: 'Krakow, Rynek 1',
    clientCompanyName: 'Klient',
    contractorCompanyName: 'Wykonawca',
    formStage: 'WRealizacji',
    businessStatus: 'WRealizacji',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Completed',
    coordinatorContact: null,
    partnerContact: null,
    foremanWorkflowStatus: 'W_REALIZACJI',
    stageData: undefined,
    ...overrides,
  }
}

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-work-documentation',
    orderNumber: 'ZLV2-P',
    businessStatus: 'WRealizacji',
    formStage: 'WRealizacji',
    activeStepId: 'workDocumentationReview',
    steps: [
      { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
      { stepId: 'workDocumentationReview', status: 'active', blockers: ['FOREMAN_K3_REVIEW_REQUIRED'] },
    ],
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
      keysLocation: 'Portiernia',
      oldTechnologyPdf: '',
      newTechnologyPdf: '',
      workGuidelines: 'Ostroznie',
      copperInstallationScope: '',
      aggregatesLocation: '',
      crewWorkLimitations: '',
      itemsToTake: '',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'ReadyForExecution',
      dataComplete: true,
      estimatedAmount: '1200',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: 'worker-1',
      foreman: 'Brygadzista 1',
      workerIds: ['worker-1'],
      workers: 'Brygadzista 1',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: '2026-05-13T08:00:00Z',
      executionDoneAt: null,
      foremanWorkflowStatus: 'W_REALIZACJI',
      workDocumentationReadyForSealing: false,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: null,
      foremanWorkflow: null,
    },
    invoiceSnapshot: {
      invoiceIssued: false,
      modernizationProtocolApproved: false,
      canIssueInvoice: false,
      paymentCompleted: false,
    },
    ...overrides,
  }
}

function renderPage() {
  return render(
    <I18nProvider>
      <MemoryRouter>
        <OrdersV2CoordinatorDispatchBoardPage todayOverrideIso="2026-05-13" />
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('OrdersV2CoordinatorDispatchBoardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    responsiveMocks.isMobile = false
    realtimeMocks.handler = null
    window.localStorage.clear()
    listWorkersMock.mockResolvedValue(Array.from({ length: 10 }, (_, index) => makeWorker(index + 1)))
    listBoardMock.mockResolvedValue(makeBoardItems())
    getOrderMock.mockResolvedValue(makeOrderState())
    getTimelineMock.mockResolvedValue(makeTimeline())
  })

  test('renders the new 14-day dispatch board for 150 orders and 10 foremen', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-board')).toBeInTheDocument())

    expect(screen.getByRole('heading', { name: 'Radar koordynatora' })).toBeInTheDocument()
    expect(screen.getAllByTestId(/^orders-v2-dispatch-day-/)).toHaveLength(14)
    expect(screen.getAllByTestId(/^orders-v2-dispatch-lane-worker-/)).toHaveLength(10)
    expect(screen.getByTestId('orders-v2-dispatch-lane-unassigned')).toBeInTheDocument()
    expect(screen.queryByText('Brak zlecenia')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Nieobsadzone')
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Braki danych')
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Do dokumentacji prac')
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Do faktury')
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Zakonczone')
    expect(screen.getByTestId('orders-v2-dispatch-cell-overflow-worker-1-2026-05-13')).toHaveTextContent('+')
    expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toHaveTextContent('ZLV2-P')
    expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toHaveTextContent('Krakow')
  })

  test('keeps full order number and address readable on dispatch cards', async () => {
    listBoardMock.mockResolvedValue([
      makeItem({
        orderId: 'order-readable-long',
        orderNumber: 'ZLV2-20260517-WYRHEPB2',
        executionDate: '2026-05-13',
        locationLabel: 'Warszawa, ul. Prosta 1',
        laneId: 'worker-1',
        lanePrimaryLabel: 'Brygadzista 1',
        foremanLabel: 'Brygadzista 1',
      }),
    ])

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-readable-long')).toBeInTheDocument())

    const grid = screen.getByRole('grid')
    const number = screen.getByTestId('orders-v2-dispatch-card-number-order-readable-long')
    const location = screen.getByTestId('orders-v2-dispatch-card-location-order-readable-long')

    expect(grid).toHaveStyle({ minWidth: '2656px' })
    expect(number).toHaveTextContent('ZLV2-20260517-WYRHEPB2')
    expect(number).toHaveClass('whitespace-normal')
    expect(number).toHaveClass('break-words')
    expect(number).not.toHaveClass('truncate')
    expect(location).toHaveTextContent('Warszawa, ul. Prosta 1')
    expect(location).toHaveClass('whitespace-normal')
    expect(location).toHaveClass('break-words')
    expect(location).not.toHaveClass('truncate')
  })

  test('toggles invoice reaction filter and keeps order cards clickable after clearing it', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-invoice')).toBeInTheDocument())
    const invoiceReaction = screen.getByTestId('orders-v2-dispatch-reaction-invoices')
    expect(invoiceReaction).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-dispatch-card-order-unassigned')).toBeInTheDocument()

    fireEvent.click(invoiceReaction)

    await waitFor(() => expect(invoiceReaction).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByTestId('orders-v2-dispatch-card-order-invoice')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-dispatch-card-order-work-documentation')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-dispatch-card-order-unassigned')).not.toBeInTheDocument()

    fireEvent.click(invoiceReaction)

    await waitFor(() => expect(invoiceReaction).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument())
  })

  test('toggles completed reaction filter without mixing completed orders into invoices', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-completed')).toBeInTheDocument())
    const completedReaction = screen.getByTestId('orders-v2-dispatch-reaction-completed')
    const invoiceReaction = screen.getByTestId('orders-v2-dispatch-reaction-invoices')

    expect(completedReaction).toHaveTextContent('Zakonczone')
    expect(invoiceReaction).toHaveTextContent('Do faktury')

    fireEvent.click(completedReaction)

    await waitFor(() => expect(completedReaction).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByTestId('orders-v2-dispatch-card-order-completed')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-dispatch-card-order-invoice')).not.toBeInTheDocument()
  })

  test('styles both scrollable calendar surfaces with the shared scrollbar utility', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-board')).toBeInTheDocument())
    const board = screen.getByTestId('orders-v2-dispatch-board')
    const styledScrollAreas = board.querySelectorAll('.styled-scrollbar')

    expect(styledScrollAreas).toHaveLength(2)
    expect(styledScrollAreas[0]).toHaveClass('overflow-x-auto')
    expect(styledScrollAreas[1]).toHaveClass('overflow-auto')
  })

  test('opens a right drawer on desktop and routes primary CTA to the active workDocumentation section', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument())
    const panel = screen.getByTestId('orders-v2-dispatch-order-panel')
    expect(panel).toHaveAttribute('data-mode', 'desktop')
    expect(within(panel).getByText('Nastepny krok')).toBeInTheDocument()
    expect(within(panel).getByText('Dokumentacja prac')).toBeInTheDocument()
    expect(within(panel).getByText('Status aktywnego kroku')).toBeInTheDocument()
    expect(within(panel).getByText('Aktualny krok: Dokumentacja prac')).toBeInTheDocument()
    expect(within(panel).getByText('Do domkniecia tego kroku:')).toBeInTheDocument()
    expect(within(panel).getByText('Sprawdz stan po demontazu od brygadzisty.')).toBeInTheDocument()
    expect(within(panel).queryByTestId('orders-v2-dispatch-details-disclosure')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Szczegoly techniczne i dokumenty')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Brygadzista')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Podwykonawca')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Obsada')).not.toBeInTheDocument()
    expect(within(panel).getByTestId('orders-v2-dispatch-primary-cta')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-work-documentation?returnTo=coordinator-calendar#coordinator-work-documentation',
    )
    expect(within(panel).queryByTestId('orders-v2-dispatch-secondary-cta')).not.toBeInTheDocument()
  })

  test('describes the active step as not blocked when it has no blockers', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      activeStepId: 'executionHandoff',
      steps: [
        { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
        { stepId: 'executionHandoff', status: 'active', blockers: [] },
      ],
    }))

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument())
    const panel = screen.getByTestId('orders-v2-dispatch-order-panel')
    expect(within(panel).getByText('Status aktywnego kroku')).toBeInTheDocument()
    expect(within(panel).getByText('Aktualny krok: Start realizacji')).toBeInTheDocument()
    expect(within(panel).getByText('Zlecenie nie jest zablokowane. Do domkniecia jest aktualny krok.')).toBeInTheDocument()
  })

  test('uses a full-screen sheet on mobile without losing board context in the DOM', async () => {
    responsiveMocks.isMobile = true
    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toHaveAttribute('data-mode', 'mobile')
    expect(screen.getByTestId('orders-v2-dispatch-board')).toBeInTheDocument()
  })

  test('refreshes board and keeps the selected drawer open after realtime order changes', async () => {
    listBoardMock
      .mockResolvedValueOnce([
        makeItem({
          orderId: 'order-work-documentation',
          orderNumber: 'ZLV2-P',
          plannerBadge: 'WorkDocumentations',
          laneId: 'worker-1',
          lanePrimaryLabel: 'Brygadzista 1',
          foremanLabel: 'Brygadzista 1',
        }),
      ])
      .mockResolvedValueOnce([
        makeItem({
          orderId: 'order-work-documentation',
          orderNumber: 'ZLV2-P',
          plannerBadge: 'Invoices',
          laneId: 'worker-1',
          lanePrimaryLabel: 'Brygadzista 1',
          foremanLabel: 'Brygadzista 1',
        }),
      ])
    getOrderMock
      .mockResolvedValueOnce(makeOrderState())
      .mockResolvedValueOnce(makeOrderState({ businessStatus: 'WystawianieFaktury' }))
    getTimelineMock
      .mockResolvedValueOnce(makeTimeline())
      .mockResolvedValueOnce(makeTimeline({
        activeStepId: 'invoice',
        steps: [
          { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
          { stepId: 'workDocumentationReview', status: 'complete', blockers: [] },
          { stepId: 'invoice', status: 'active', blockers: [] },
        ],
        invoiceSnapshot: {
          invoiceIssued: false,
          modernizationProtocolApproved: true,
          canIssueInvoice: true,
          paymentCompleted: false,
        },
      }))

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-dispatch-card-order-work-documentation'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-dispatch-primary-cta')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-work-documentation?returnTo=coordinator-calendar#coordinator-work-documentation',
    )
    await waitFor(() => expect(realtimeMocks.startActorInbox).toHaveBeenCalledWith(expect.any(Function)))

    await act(async () => {
      realtimeMocks.handler?.({ orderId: 'order-work-documentation', changeKind: 'workflow' })
    })

    await waitFor(() => expect(listBoardMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(getTimelineMock).toHaveBeenCalledTimes(2))
    expect(getOrderMock).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('orders-v2-dispatch-order-panel')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-dispatch-primary-cta')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-work-documentation?returnTo=coordinator-calendar#coordinator-invoice',
    )
    expect(screen.getByTestId('orders-v2-dispatch-reaction-strip')).toHaveTextContent('Do faktury')
  })

  test('does not show raw i18n keys in light or dark mode', async () => {
    for (const className of ['', 'dark']) {
      document.documentElement.className = className
      const view = renderPage()
      await waitFor(() => expect(screen.getByTestId('orders-v2-dispatch-board')).toBeInTheDocument())
      expect(screen.queryByText(/ordersV2\./)).not.toBeInTheDocument()
      view.unmount()
    }
  })
})
