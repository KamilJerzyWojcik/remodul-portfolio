import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { OrdersV2CoordinatorPlannerPage } from './OrdersV2CoordinatorPlannerPage'

const responsiveMocks = vi.hoisted(() => ({
  isMobile: false,
  isTablet: false,
}))

const listOrderV2CoordinatorBoardMock = vi.fn()
const getOrderV2Mock = vi.fn()
const getOrderV2CoordinatorTimelineMock = vi.fn()
const listWorkersMock = vi.fn()
const PLANNER_PAGE_TEST_TIMEOUT_MS = 10_000

vi.mock('../../hooks/useMediaQuery', () => ({
  useIsMobile: () => responsiveMocks.isMobile,
  useIsTablet: () => responsiveMocks.isTablet,
}))

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    language: 'pl',
    setLanguage: vi.fn(),
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Contractor',
      ordersRole: 'Koordynator',
      accountId: 'acc-1',
      companyName: 'Test',
    },
  }),
}))

vi.mock('./ordersV2Api', async () => {
  const actual = await vi.importActual<typeof import('./ordersV2Api')>('./ordersV2Api')
  return {
    ...actual,
    listOrderV2CoordinatorBoard: (...args: unknown[]) => listOrderV2CoordinatorBoardMock(...args),
    getOrderV2: (...args: unknown[]) => getOrderV2Mock(...args),
    getOrderV2CoordinatorTimeline: (...args: unknown[]) => getOrderV2CoordinatorTimelineMock(...args),
    listWorkers: (...args: unknown[]) => listWorkersMock(...args),
  }
})

function makeBoardItem(overrides?: Record<string, unknown>) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-09',
    locationLabel: 'Warszawa, ul. Kwiatowa 2',
    timeWindowLabel: null,
    plannerBadge: 'MissingDetails',
    plannerHint: 'ordersV2.coordinatorPlanner.hint.missingDetails',
    isToday: true,
    laneKind: 'unassigned',
    laneId: 'lane-unassigned',
    lanePrimaryLabel: 'Nieprzypisane',
    laneSecondaryLabel: 'Przeciagnij do ekipy',
    foremanLabel: null,
    subcontractorLabel: null,
    subcontractorAssigned: false,
    crewStatus: null,
    ...overrides,
  }
}

function makeOrderState(overrides?: Record<string, unknown>) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-09',
    location: 'Warszawa, ul. Kwiatowa 2',
    formStage: 'ZbieranieInformacji',
    businessStatus: 'DoUzupelnienia',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: null,
    coordinatorContact: null,
    stageData: {
      initialization: {
        location: 'Warszawa, ul. Kwiatowa 2',
        sapNumber: 'SAP-1',
        partnerId: 'partner-1',
        specialistAccountId: 'specialist-1',
      },
      dataCollection: {
        specialistTechnical: {
          keysLocation: 'Portiernia',
          oldTechnologyPdf: '',
          newTechnologyPdf: '',
          workGuidelines: 'Maska',
          copperInstallationScope: 'Zakres',
          aggregatesLocation: '',
          crewWorkLimitations: '08:00-16:00',
          itemsToTake: 'Rury',
          itemsToWarehouse: '',
          additionalInformation: '',
          complete: false,
        },
        coordinatorCrew: {
          subcontractorId: null,
          delegated: false,
          estimatedAmount: '',
          foreman: '',
          workers: '',
          foremanWorkerId: null,
          workerIds: [],
          crewStatus: null,
          complete: false,
        },
      },
      execution: {
        demolitionAmount: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        executionStartedAt: null,
        executionDoneAt: null,
      },
      invoice: {
        invoiceIssued: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
      },
    },
    ...overrides,
  }
}

function makeCoordinatorTimeline(overrides?: Record<string, unknown>) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    businessStatus: 'DoUzupelnienia',
    formStage: 'ZbieranieInformacji',
    activeStepId: 'waitingForSpecialistData',
    steps: [
      { stepId: 'waitingForSpecialistData', status: 'active', blockers: [] },
      { stepId: 'warehouseObjects', status: 'pending', blockers: [] },
      { stepId: 'estimate', status: 'pending', blockers: [] },
      { stepId: 'crewAssignment', status: 'pending', blockers: [] },
    ],
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: false,
      keysLocation: 'Portiernia',
      oldTechnologyPdf: '',
      newTechnologyPdf: '',
      workGuidelines: 'Maska',
      copperInstallationScope: 'Zakres',
      aggregatesLocation: '',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Rury',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'WaitingForSpecialistData',
      dataComplete: false,
      estimatedAmount: '',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: null,
      foreman: '',
      workerIds: [],
      workers: '',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: null,
      executionDoneAt: null,
      foremanWorkflowStatus: 'not_started',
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

function makeWorker(overrides?: Record<string, unknown>) {
  return {
    workerId: 'worker-1',
    subcontractorId: null,
    firstName: 'Jan',
    lastName: 'Brygadzista',
    phone: '123456789',
    email: 'jan@example.com',
    isActive: true,
    ...overrides,
  }
}

describe('OrdersV2CoordinatorPlannerPage', () => {
  const scrollToMock = vi.fn()
  const scrollIntoViewMock = vi.fn()

  beforeEach(() => {
    listOrderV2CoordinatorBoardMock.mockReset()
    getOrderV2Mock.mockReset()
    getOrderV2CoordinatorTimelineMock.mockReset()
    listWorkersMock.mockReset()
    getOrderV2CoordinatorTimelineMock.mockResolvedValue(makeCoordinatorTimeline())
    scrollToMock.mockReset()
    scrollIntoViewMock.mockReset()
    responsiveMocks.isMobile = false
    responsiveMocks.isTablet = false
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollToMock,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoViewMock,
    })
  })

  test('renders 14-day board with compact day strip, unassigned band, and dynamic foreman rows', async () => {
    listWorkersMock.mockResolvedValue([
      makeWorker({ workerId: 'worker-jan', firstName: 'Jan', lastName: 'Brygadzista' }),
    ])
    listOrderV2CoordinatorBoardMock.mockResolvedValue([
      makeBoardItem(),
      makeBoardItem({
        orderId: 'order-3',
        orderNumber: 'ZLV2-3',
        executionDate: '2026-03-09',
        isToday: true,
        plannerBadge: 'MissingEstimate',
        plannerHint: 'ordersV2.coordinatorPlanner.hint.missingEstimate',
        laneKind: 'foreman',
        laneId: 'lane-foreman-1',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
      makeBoardItem({
        orderId: 'order-2',
        orderNumber: 'ZLV2-2',
        executionDate: '2026-03-10',
        isToday: false,
        plannerBadge: 'Invoices',
        plannerHint: 'ordersV2.coordinatorPlanner.hint.awaitingPayment',
        laneKind: 'foreman',
        laneId: 'lane-foreman-1',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
    ])
    getOrderV2Mock.mockResolvedValue(makeOrderState())
    getOrderV2CoordinatorTimelineMock.mockResolvedValue(makeCoordinatorTimeline())

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorPlannerPage todayOverrideIso="2026-03-09" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-board')).toBeInTheDocument())
    await waitFor(() => expect(getOrderV2Mock).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(getOrderV2CoordinatorTimelineMock).toHaveBeenCalledWith('order-1'))
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-overview')).toBeInTheDocument()
    expect(screen.queryByText('ordersV2.coordinatorPlanner.loadOverviewTitle')).not.toBeInTheDocument()
    expect(screen.queryByText('ordersV2.coordinatorPlanner.loadOverviewHint')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ordersV2.coordinatorPlanner.viewGrid' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ordersV2.coordinatorPlanner.viewList' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-planner-list-view')).not.toBeInTheDocument()
    expect(screen.getAllByTestId(/^orders-v2-coordinator-planner-load-cell-\d{4}-\d{2}-\d{2}$/)).toHaveLength(14)
    expect(screen.getByTestId('orders-v2-coordinator-planner-summary-today')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-range')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-day-load-2026-03-09')).toHaveTextContent('2')
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-overview-day-load-2026-03-09')).toHaveAttribute('data-activity-badge', 'true')
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-unassigned-2026-03-09')).toHaveTextContent('1')
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-alert')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-alert-total')).toHaveTextContent('1')
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-alert-day-2026-03-09')).toHaveTextContent('1')
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-lane-unassigned')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^orders-v2-coordinator-planner-day-\d{4}-\d{2}-\d{2}$/)).toHaveLength(14)
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-lane-foreman')).toHaveTextContent('Jan Brygadzista')
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-total-lane-foreman-1')).toHaveTextContent('2')
    expect(screen.getByTestId('orders-v2-coordinator-planner-main').className).not.toContain('xl:grid-cols')
    expect(screen.queryByTestId('orders-v2-coordinator-planner-details-modal')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-planner-details')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-summary-invoices'))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-coordinator-planner-card-order-1')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-2')).toBeInTheDocument()
  }, PLANNER_PAGE_TEST_TIMEOUT_MS)

  test('planner overview exposes foreman filter and narrows cards to selected foreman lane', async () => {
    listWorkersMock.mockResolvedValue([
      makeWorker({ workerId: 'worker-jan', firstName: 'Jan', lastName: 'Brygadzista' }),
      makeWorker({ workerId: 'worker-anna', firstName: 'Anna', lastName: 'Nowak' }),
      makeWorker({ workerId: 'worker-piotr', firstName: 'Piotr', lastName: 'Kowalski' }),
    ])
    listOrderV2CoordinatorBoardMock.mockResolvedValue([
      makeBoardItem({
        orderId: 'order-unassigned',
        orderNumber: 'ZLV2-U',
        executionDate: '2026-03-09',
        laneKind: 'unassigned',
        laneId: 'lane-unassigned',
        lanePrimaryLabel: 'Nieprzypisane',
        foremanLabel: null,
      }),
      makeBoardItem({
        orderId: 'order-jan-1',
        orderNumber: 'ZLV2-J1',
        executionDate: '2026-03-09',
        laneKind: 'foreman',
        laneId: 'worker-jan',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
      makeBoardItem({
        orderId: 'order-jan-2',
        orderNumber: 'ZLV2-J2',
        executionDate: '2026-03-10',
        laneKind: 'foreman',
        laneId: 'worker-jan',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
      makeBoardItem({
        orderId: 'order-anna',
        orderNumber: 'ZLV2-A1',
        executionDate: '2026-03-10',
        laneKind: 'foreman',
        laneId: 'worker-anna',
        lanePrimaryLabel: 'Anna Nowak',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Anna Nowak',
      }),
    ])
    getOrderV2Mock.mockResolvedValue(makeOrderState({ orderId: 'order-jan-1', orderNumber: 'ZLV2-J1' }))

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorPlannerPage todayOverrideIso="2026-03-09" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-foreman-filter')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-coordinator-planner-foreman-filter')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText('ordersV2.coordinatorPlanner.filters.foreman')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Piotr Kowalski' })).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('orders-v2-coordinator-planner-foreman-filter'), {
      target: { value: 'worker-jan' },
    })

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-foreman-chip')).toHaveTextContent('Jan Brygadzista'))
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-jan-1')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-jan-2')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-planner-card-order-anna')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-planner-card-order-unassigned')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-cell-2026-03-09')).toHaveAttribute('data-has-orders', 'true')
    expect(screen.getByTestId('orders-v2-coordinator-planner-load-overview-day-load-2026-03-09')).toHaveTextContent('1')

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-foreman-clear'))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-coordinator-planner-foreman-chip')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-anna')).toBeInTheDocument()
  }, PLANNER_PAGE_TEST_TIMEOUT_MS)

  test('mobile web keeps the board instead of falling back to list mode', async () => {
    responsiveMocks.isMobile = true
    listWorkersMock.mockResolvedValue([
      makeWorker({ workerId: 'worker-jan', firstName: 'Jan', lastName: 'Brygadzista' }),
    ])
    listOrderV2CoordinatorBoardMock.mockResolvedValue([
      makeBoardItem(),
      makeBoardItem({
        orderId: 'order-2',
        orderNumber: 'ZLV2-2',
        executionDate: '2026-03-10',
        isToday: false,
        laneKind: 'foreman',
        laneId: 'worker-jan',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
    ])
    getOrderV2Mock.mockResolvedValue(makeOrderState())

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorPlannerPage todayOverrideIso="2026-03-09" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-board')).toBeInTheDocument())
    expect(screen.getAllByTestId(/^orders-v2-coordinator-planner-load-cell-\d{4}-\d{2}-\d{2}$/)).toHaveLength(7)
    expect(screen.getAllByTestId(/^orders-v2-coordinator-planner-day-\d{4}-\d{2}-\d{2}$/)).toHaveLength(7)
    expect(screen.queryByTestId('orders-v2-coordinator-planner-list-view')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ordersV2.coordinatorPlanner.viewList' })).not.toBeInTheDocument()
  }, PLANNER_PAGE_TEST_TIMEOUT_MS)

  test('clicking overview day scrolls the board toward that day column', async () => {
    listWorkersMock.mockResolvedValue([
      makeWorker({ workerId: 'worker-jan', firstName: 'Jan', lastName: 'Brygadzista' }),
    ])
    listOrderV2CoordinatorBoardMock.mockResolvedValue([
      makeBoardItem(),
      makeBoardItem({
        orderId: 'order-2',
        orderNumber: 'ZLV2-2',
        executionDate: '2026-03-14',
        isToday: false,
        plannerBadge: 'MissingEstimate',
        plannerHint: 'ordersV2.coordinatorPlanner.hint.missingEstimate',
        laneKind: 'foreman',
        laneId: 'lane-foreman-1',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
    ])
    getOrderV2Mock.mockResolvedValue(makeOrderState())

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorPlannerPage todayOverrideIso="2026-03-09" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-load-cell-2026-03-14')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-load-cell-2026-03-14'))

    await waitFor(() =>
      expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' })),
    )
  }, PLANNER_PAGE_TEST_TIMEOUT_MS)

  test('clicking card opens centered details modal without changing route intent', async () => {
    listWorkersMock.mockResolvedValue([
      makeWorker({ workerId: 'worker-jan', firstName: 'Jan', lastName: 'Brygadzista' }),
    ])
    listOrderV2CoordinatorBoardMock.mockResolvedValue([
      makeBoardItem(),
      makeBoardItem({
        orderId: 'order-2',
        orderNumber: 'ZLV2-2',
        executionDate: '2026-03-10',
        isToday: false,
        plannerBadge: 'MissingEstimate',
        plannerHint: 'ordersV2.coordinatorPlanner.hint.missingEstimate',
        laneKind: 'foreman',
        laneId: 'lane-foreman-1',
        lanePrimaryLabel: 'Jan Brygadzista',
        laneSecondaryLabel: 'Wlasna ekipa',
        foremanLabel: 'Jan Brygadzista',
      }),
    ])
    const readyForCrewOrder = makeOrderState({ orderId: 'order-2', orderNumber: 'ZLV2-2', executionDate: '2026-03-10' })
    readyForCrewOrder.stageData.dataCollection.specialistTechnical.complete = true

    getOrderV2Mock
      .mockResolvedValueOnce(makeOrderState())
      .mockResolvedValueOnce(readyForCrewOrder)
      .mockResolvedValue(makeOrderState())
    getOrderV2CoordinatorTimelineMock
      .mockResolvedValueOnce(makeCoordinatorTimeline())
      .mockResolvedValueOnce(makeCoordinatorTimeline({
        orderId: 'order-2',
        orderNumber: 'ZLV2-2',
        activeStepId: 'crewAssignment',
        specialistSnapshot: {
          ...makeCoordinatorTimeline().specialistSnapshot,
          dataComplete: true,
        },
        coordinatorSnapshot: {
          ...makeCoordinatorTimeline().coordinatorSnapshot,
          coordinatorStage2State: 'AwaitingEstimateAndCrew',
          estimatedAmount: '1200',
        },
      }))
      .mockResolvedValue(makeCoordinatorTimeline())

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorPlannerPage todayOverrideIso="2026-03-09" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-2')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-coordinator-planner-details-modal')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-card-order-2'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-planner-details-modal')).toBeInTheDocument())
    const modal = screen.getByTestId('orders-v2-coordinator-planner-details-modal')
    expect(within(modal).getByTestId('orders-v2-coordinator-planner-focus-summary')).toHaveTextContent('ZLV2-2')
    expect(within(modal).getByTestId('orders-v2-coordinator-planner-focus-next-step')).toHaveTextContent(
      'ordersV2.coordinatorFlow.steps.crewAssignment.title',
    )
    expect(within(modal).getByTestId('orders-v2-coordinator-planner-action-card')).toBeInTheDocument()
    expect(within(modal).queryByTestId('orders-v2-coordinator-command-center')).not.toBeInTheDocument()
    expect(within(modal).queryByTestId('orders-v2-coordinator-action-feed')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-card-order-1'))
    await waitFor(() =>
      expect(within(screen.getByTestId('orders-v2-coordinator-planner-details-modal')).getByTestId(
        'orders-v2-coordinator-planner-focus-summary',
      )).toHaveTextContent('ZLV2-1'),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Zamknij' }))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-coordinator-planner-details-modal')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-coordinator-planner-board')).toBeInTheDocument()
  }, PLANNER_PAGE_TEST_TIMEOUT_MS)
})
