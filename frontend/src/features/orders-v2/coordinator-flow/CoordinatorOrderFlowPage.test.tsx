import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { I18nProvider } from '../../../i18n/I18nProvider'
import {
  cancelOrderV2WarehousemanTask,
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2State,
} from '../ordersV2Api'
import { CoordinatorOrderFlowPage } from './CoordinatorOrderFlowPage'
import { CoordinatorOrderOverviewPage } from './CoordinatorOrderOverviewPage'
import { COORDINATOR_FLOW_STEP_IDS } from './coordinatorFlowModel'

const realtimeMocks = vi.hoisted(() => ({
  handler: null as null | ((event: { orderId: string; changeKind: string }) => void),
  start: vi.fn(),
  stop: vi.fn(),
}))

vi.mock('../ordersV2Api', async () => {
  const actual = await vi.importActual<typeof import('../ordersV2Api')>('../ordersV2Api')
  return {
    ...actual,
    cancelOrderV2WarehousemanTask: vi.fn(),
    getOrderV2: vi.fn(),
    getOrderV2CoordinatorTimeline: vi.fn(),
  }
})

vi.mock('../realtime/ordersV2Realtime', () => ({
  createOrdersV2RealtimeConnection: () => ({
    start: realtimeMocks.start.mockImplementation(async (_orderId: string, handler: (event: { orderId: string; changeKind: string }) => void) => {
      realtimeMocks.handler = handler
    }),
    stop: realtimeMocks.stop.mockResolvedValue(undefined),
  }),
}))

const getOrderMock = vi.mocked(getOrderV2)
const getTimelineMock = vi.mocked(getOrderV2CoordinatorTimeline)
const cancelWarehousemanTaskMock = vi.mocked(cancelOrderV2WarehousemanTask)

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    businessStatus: 'Gotowe72h',
    formStage: 'ZbieranieInformacji',
    activeStepId: 'estimate',
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
      stepId,
      status: stepId === 'estimate' ? 'active' : 'pending',
      blockers: [],
    })),
    decisionItems: [
      {
        itemId: 'event-1',
        stepId: 'estimate',
        eventType: 'StageUpdated',
        actorRole: 'Koordynator',
        occurredAt: '2026-03-09T10:00:00Z',
        payload: null,
      },
    ],
    specialistSnapshot: {
      dataComplete: true,
      activityDescription: 'Likwidacja',
      keysLocation: 'Portiernia',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Ostroznie',
      copperInstallationScope: 'Zakres A',
      aggregatesLocation: 'Dach',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Drabina',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'ReadyForExecution',
      dataComplete: true,
      estimatedAmount: '2100',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: 'worker-1',
      foreman: 'Jan Monter',
      workerIds: ['worker-1'],
      workers: 'Jan Monter',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: '2026-03-10T10:00:00Z',
      executionDoneAt: '2026-03-10T12:00:00Z',
      foremanWorkflowStatus: 'ZAKONCZONA',
      workDocumentationReadyForSealing: true,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: { fileName: 'work-documentation.pdf', sealedAtUtc: '2026-03-10T12:30:00Z', status: 'sealed' },
      warehousemanTask: null,
    },
    invoiceSnapshot: {
      invoiceIssued: true,
      modernizationProtocolApproved: true,
      canIssueInvoice: false,
      paymentCompleted: true,
    },
    ...overrides,
  }
}

function makeDetails(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-10',
    location: 'Warszawa, ul. Prosta 1',
    clientCompanyName: 'Klient',
    contractorCompanyName: 'Wykonawca',
    formStage: 'ZbieranieInformacji',
    businessStatus: 'Gotowe72h',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Completed',
    coordinatorContact: null,
    partnerContact: null,
    foremanWorkflowStatus: 'ZAKONCZONA',
    stageData: undefined,
    ...overrides,
  }
}

function renderWithRoute(path: string, route: string, element: ReactElement) {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={element} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('CoordinatorOrderFlowPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    realtimeMocks.handler = null
    window.localStorage.clear()
    cancelWarehousemanTaskMock.mockResolvedValue(undefined)
  })

  test('renders completed screen for closed coordinator order instead of the working flow', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      businessStatus: 'Zamkniete',
      activeStepId: 'completed',
      steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
        stepId,
        status: stepId === 'completed' ? 'active' : 'complete',
        blockers: [],
      })),
    }))
    getOrderMock.mockResolvedValue(makeDetails({ businessStatus: 'Zamkniete' }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-completed-screen')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-flow-completed-header')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-completed-back-to-list')).toHaveAttribute(
      'href',
      '/orders-v2/coordinator',
    )
    expect(screen.getByTestId('coordinator-flow-completed-documents')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/documents',
    )
    expect(screen.getByTestId('coordinator-flow-completed-overview')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/overview',
    )
    expect(screen.getByTestId('coordinator-flow-completed-context')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-completed-settlement')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-completed-documents-summary')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-completed-field-work')).toBeInTheDocument()
    expect(screen.getAllByText('ZLV2-1')).toHaveLength(1)
    expect(screen.getAllByText('Warszawa, ul. Prosta 1')).toHaveLength(1)
    expect(screen.getAllByText('10 marca 2026')).toHaveLength(1)
    expect(screen.queryByTestId('coordinator-flow-stepper')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-compact-stepper')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-overview-link')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-documents-link')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-mobile-overview-link')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-details-stage-2-step-coordinator-complete-status')).not.toBeInTheDocument()
  })

  test('completed screen shows open warehouseman task and lets coordinator cancel it with timeline reload', async () => {
    getTimelineMock
      .mockResolvedValueOnce(makeTimeline({
        businessStatus: 'Zamkniete',
        activeStepId: 'completed',
        steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
          stepId,
          status: stepId === 'completed' ? 'active' : 'complete',
          blockers: [],
        })),
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          warehousemanTask: {
            status: 'open',
            canCancel: true,
            completedAt: null,
            cancelledAt: null,
            completedObjects: 0,
            totalObjects: 2,
          },
        },
      }))
      .mockResolvedValueOnce(makeTimeline({
        businessStatus: 'Zamkniete',
        activeStepId: 'completed',
        steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
          stepId,
          status: stepId === 'completed' ? 'active' : 'complete',
          blockers: [],
        })),
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          warehousemanTask: {
            status: 'cancelled',
            canCancel: false,
            completedAt: null,
            cancelledAt: '2026-03-10T13:00:00Z',
            completedObjects: 0,
            totalObjects: 2,
          },
        },
      }))
    getOrderMock.mockResolvedValue(makeDetails({ businessStatus: 'Zamkniete' }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-completed-warehouseman-task')).toBeInTheDocument())
    expect(screen.getByTestId('coordinator-flow-completed-warehouseman-status')).toHaveTextContent('Czekamy na magazyniera')
    expect(screen.getByTestId('coordinator-flow-completed-warehouseman-progress')).toHaveTextContent('0/2')

    fireEvent.click(screen.getByTestId('coordinator-flow-cancel-warehouseman-task'))

    await waitFor(() => expect(cancelWarehousemanTaskMock).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(getTimelineMock).toHaveBeenCalledTimes(2))
    expect(getOrderMock).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('coordinator-flow-completed-warehouseman-status')).toHaveTextContent('Anulowane ręcznie')
    expect(screen.queryByTestId('coordinator-flow-cancel-warehouseman-task')).not.toBeInTheDocument()
  })

  test('completed screen shows completed warehouseman task without cancel action', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      businessStatus: 'Zamkniete',
      activeStepId: 'completed',
      steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
        stepId,
        status: stepId === 'completed' ? 'active' : 'complete',
        blockers: [],
      })),
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        warehousemanTask: {
          status: 'completed',
          canCancel: false,
          completedAt: '2026-03-10T13:00:00Z',
          cancelledAt: null,
          completedObjects: 2,
          totalObjects: 2,
        },
      },
    }))
    getOrderMock.mockResolvedValue(makeDetails({ businessStatus: 'Zamkniete' }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-completed-warehouseman-task')).toBeInTheDocument())
    expect(screen.getByTestId('coordinator-flow-completed-warehouseman-status')).toHaveTextContent('Zaliczony')
    expect(screen.getByTestId('coordinator-flow-completed-warehouseman-progress')).toHaveTextContent('2/2')
    expect(screen.queryByTestId('coordinator-flow-cancel-warehouseman-task')).not.toBeInTheDocument()
  })

  test('documents action opens the coordinator documents list instead of the workDocumentation workspace', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline())
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-page')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-flow-documents-link')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/documents',
    )
  })

  test('keeps calendar return target when coordinator order was opened from dispatch board', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline())
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1?returnTo=coordinator-calendar',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-page')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-flow-back-to-return')).toHaveAttribute(
      'href',
      '/orders-v2/coordinator/calendar',
    )
    expect(screen.getByTestId('coordinator-flow-overview-link')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/overview?returnTo=coordinator-calendar',
    )
    expect(screen.getByTestId('coordinator-flow-documents-link')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/documents?returnTo=coordinator-calendar',
    )
  })

  test('keeps list return target as default for direct coordinator order entry', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline())
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-page')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-flow-back-to-return')).toHaveAttribute(
      'href',
      '/orders-v2/coordinator',
    )
  })

  test('completed coordinator order keeps calendar return target', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      businessStatus: 'Zamkniete',
      activeStepId: 'completed',
      steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
        stepId,
        status: stepId === 'completed' ? 'active' : 'complete',
        blockers: [],
      })),
    }))
    getOrderMock.mockResolvedValue(makeDetails({ businessStatus: 'Zamkniete' }))

    renderWithRoute(
      '/orders-v2/orders/order-1?returnTo=coordinator-calendar',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-completed-screen')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-flow-completed-back-to-list')).toHaveAttribute(
      'href',
      '/orders-v2/coordinator/calendar',
    )
  })

  test('renders a compact stepper below xl and keeps the full stepper desktop-only', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      businessStatus: 'WRealizacji',
      formStage: 'WRealizacji',
      activeStepId: 'workDocumentationReview',
    }))
    getOrderMock.mockResolvedValue(makeDetails({ businessStatus: 'WRealizacji', formStage: 'WRealizacji' }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-page')).toBeInTheDocument())

    const compactStepper = screen.getByTestId('coordinator-flow-compact-stepper')
    expect(compactStepper).toHaveTextContent('Krok 7 z 10')
    expect(compactStepper).toHaveTextContent('Dokumentacja prac')
    expect(compactStepper).toHaveTextContent('Aktywne')
    expect(screen.getByTestId('coordinator-flow-compact-stepper-progress')).toHaveAttribute('aria-valuenow', '70')
    expect(screen.getByTestId('coordinator-flow-compact-stepper-details')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-stepper')).toHaveClass('hidden', 'xl:block')
  })

  test('overview page is readonly and shows coordinator warehouse objects', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        warehouseTransportRequired: true,
        itemsToWarehouse: 'Agregaty',
      },
      coordinatorSnapshot: {
        ...makeTimeline().coordinatorSnapshot,
        warehouseDeliveryObjects: [
          {
            objectId: 'object-2',
            name: 'Zbiornik buforowy',
            tag: 'Magazyn klienta',
            status: 'Do wysyłki (magazyn klienta)',
            transportToWarehouse: true,
            sequence: 2,
          },
          {
            objectId: 'object-1',
            name: 'Agregat 1',
            tag: 'Magazyn klienta',
            status: 'Do wysyłki (magazyn klienta)',
            transportToWarehouse: true,
            sequence: 1,
          },
        ],
      },
    }))
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1/overview',
      '/orders-v2/orders/:orderId/overview',
      <CoordinatorOrderOverviewPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-overview-page')).toBeInTheDocument())

    expect(screen.getByText('Podgląd zlecenia')).toBeInTheDocument()
    expect(screen.getByText('Przebieg zlecenia')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-overview-decision-timeline')).not.toBeInTheDocument()
    expect(screen.queryByText('Podglad readonly')).not.toBeInTheDocument()
    expect(screen.queryByText('Os decyzji')).not.toBeInTheDocument()
    expect(screen.queryByText('Kroki flow')).not.toBeInTheDocument()
    const coordinatorSection = screen.getByTestId('coordinator-overview-coordinator')
    const specialistSection = screen.getByTestId('coordinator-overview-specialist')
    expect(specialistSection).toHaveTextContent('Opis czynności')
    expect(specialistSection).toHaveTextContent('Likwidacja')
    expect(coordinatorSection).toHaveTextContent('Obiekty do demontażu / magazynu')
    expect(coordinatorSection).toHaveTextContent('Agregat 1')
    expect(coordinatorSection).toHaveTextContent('Zbiornik buforowy')
    expect(coordinatorSection).toHaveTextContent('Do wysyłki (magazyn klienta)')
    expect(coordinatorSection.textContent?.indexOf('Agregat 1')).toBeLessThan(
      coordinatorSection.textContent?.indexOf('Zbiornik buforowy') ?? -1,
    )
    const foremanSection = screen.getByTestId('coordinator-overview-foreman')
    expect(foremanSection).toHaveTextContent('Start prac')
    expect(foremanSection).toHaveTextContent('Demontaż')
    expect(foremanSection).toHaveTextContent('Stan po demontażu')
    expect(foremanSection).not.toHaveTextContent('K1 Start prac')
    expect(foremanSection).not.toHaveTextContent('K2 Prace i CRO')
    expect(foremanSection).not.toHaveTextContent('K3 Po pracach')
    expect(screen.getByTestId('coordinator-overview-back')).toHaveAttribute('href', '/orders-v2/orders/order-1')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-estimated-amount')).not.toBeInTheDocument()
  })

  test('overview page explains missing coordinator warehouse objects when transport is required', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        warehouseTransportRequired: true,
        itemsToWarehouse: 'Agregaty',
      },
    }))
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1/overview',
      '/orders-v2/orders/:orderId/overview',
      <CoordinatorOrderOverviewPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-overview-page')).toBeInTheDocument())

    const coordinatorSection = screen.getByTestId('coordinator-overview-coordinator')
    expect(coordinatorSection).toHaveTextContent('Obiekty do demontażu / magazynu')
    expect(coordinatorSection).toHaveTextContent('Brak obiektów dodanych przez koordynatora.')
  })

  test('workDocumentation review shows blocked after-work as neutral before start work begins', async () => {
    getTimelineMock.mockResolvedValue(makeTimeline({
      businessStatus: 'WRealizacji',
      formStage: 'WRealizacji',
      activeStepId: 'workDocumentationReview',
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        executionStartedAt: '2026-03-10T08:00:00Z',
        executionDoneAt: null,
        foremanWorkflowStatus: 'GOTOWA_DO_STARTU',
        workDocumentationReadyForSealing: false,
        generatedWorkDocumentationPdf: null,
        workDocumentationApproval: null,
        sealedWorkDocumentationPdf: null,
        foremanWorkflow: {
          before: {
            status: 'not_started',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          during: {
            status: 'blocked',
            objectsCount: 0,
            croStatus: 'missing',
            croQuantityKg: null,
            completedAt: null,
          },
          after: {
            status: 'blocked',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          blockers: ['FOREMAN_BEFORE_REQUIRED'],
        },
      },
    }))
    getOrderMock.mockResolvedValue(makeDetails({
      businessStatus: 'WRealizacji',
      formStage: 'WRealizacji',
      foremanWorkflowStatus: 'GOTOWA_DO_STARTU',
    }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-step-work-documentation-review')).toBeInTheDocument())

    const afterWorkStep = screen.getByTestId('coordinator-flow-work-documentation-step-after-work')
    expect(screen.getByText('Czekamy na start prac od brygadzisty.')).toBeInTheDocument()
    expect(afterWorkStep).toHaveTextContent('Stan po demontazu')
    expect(afterWorkStep).toHaveTextContent('Zablokowane')
    expect(afterWorkStep).not.toHaveTextContent('Do poprawy')
    expect(afterWorkStep).toHaveClass('border-border')
    expect(afterWorkStep).not.toHaveClass('border-danger-border')
  })

  test('flow page refetches details and timeline after realtime order changes', async () => {
    getTimelineMock
      .mockResolvedValueOnce(makeTimeline())
      .mockResolvedValueOnce(makeTimeline({
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
      }))
    getOrderMock
      .mockResolvedValueOnce(makeDetails())
      .mockResolvedValueOnce(makeDetails({ businessStatus: 'WRealizacji', formStage: 'WRealizacji' }))

    renderWithRoute(
      '/orders-v2/orders/order-1',
      '/orders-v2/orders/:orderId',
      <CoordinatorOrderFlowPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-page')).toBeInTheDocument())
    expect(screen.getByText('Realizacja zlecenia')).toBeInTheDocument()
    expect(screen.queryByText('Flow koordynatora')).not.toBeInTheDocument()
    await waitFor(() => expect(realtimeMocks.start).toHaveBeenCalledWith('order-1', expect.any(Function)))

    await act(async () => {
      realtimeMocks.handler?.({ orderId: 'order-1', changeKind: 'ModernizationProtocolUpdated' })
    })

    await waitFor(() => expect(getTimelineMock).toHaveBeenCalledTimes(2))
    expect(getOrderMock).toHaveBeenCalledTimes(2)
  })

  test('overview page refetches readonly data after realtime order changes', async () => {
    getTimelineMock
      .mockResolvedValueOnce(makeTimeline())
      .mockResolvedValueOnce(makeTimeline({
        invoiceSnapshot: {
          invoiceIssued: false,
          modernizationProtocolApproved: false,
          canIssueInvoice: false,
          paymentCompleted: false,
        },
      }))
    getOrderMock.mockResolvedValue(makeDetails())

    renderWithRoute(
      '/orders-v2/orders/order-1/overview',
      '/orders-v2/orders/:orderId/overview',
      <CoordinatorOrderOverviewPage />,
    )

    await waitFor(() => expect(screen.getByTestId('coordinator-overview-page')).toBeInTheDocument())
    await waitFor(() => expect(realtimeMocks.start).toHaveBeenCalledWith('order-1', expect.any(Function)))

    await act(async () => {
      realtimeMocks.handler?.({ orderId: 'order-1', changeKind: 'ModernizationProtocolUpdated' })
    })

    await waitFor(() => expect(getTimelineMock).toHaveBeenCalledTimes(2))
  })
})
