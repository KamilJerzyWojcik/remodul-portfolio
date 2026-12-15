import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { addDays } from './coordinatorPlannerDate'
import { useCoordinatorPlannerPage } from './useCoordinatorPlannerPage'
import type { OrdersV2CoordinatorPlannerItem, OrdersV2CoordinatorTimeline, OrdersV2State } from '../ordersV2Api'
import type { OrdersV2RealtimeConnection, OrdersV2RealtimeEvent } from '../realtime/ordersV2Realtime'

type CoordinatorPlannerPageArgs = Parameters<typeof useCoordinatorPlannerPage>[0]

function makeFakeRealtime() {
  let onChange: ((event: OrdersV2RealtimeEvent) => void) | null = null
  const create = (): OrdersV2RealtimeConnection => ({
    start: vi.fn().mockResolvedValue(undefined),
    startActorInbox: vi.fn((cb: (event: OrdersV2RealtimeEvent) => void) => {
      onChange = cb
      return Promise.resolve()
    }),
    stop: vi.fn().mockResolvedValue(undefined),
  })
  return { create, emit: (orderId: string) => onChange?.({ orderId, changeKind: 'workflow' }) }
}

function makeBoardItem(overrides?: Partial<OrdersV2CoordinatorPlannerItem>): OrdersV2CoordinatorPlannerItem {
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

function makeOrderState(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-09',
    location: 'Warszawa, ul. Kwiatowa 2',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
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
          collectGasForCro: false,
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

function makeCoordinatorTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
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

function UseCoordinatorPlannerPageHarness({  todayOverrideIso = '2026-03-09',
  listOrderV2CoordinatorBoard = vi.fn<CoordinatorPlannerPageArgs['listOrderV2CoordinatorBoard']>().mockResolvedValue([]),
  listWorkers = vi.fn<CoordinatorPlannerPageArgs['listWorkers']>().mockResolvedValue([]),
  getOrderV2 = vi.fn<CoordinatorPlannerPageArgs['getOrderV2']>().mockResolvedValue(makeOrderState()),
  getOrderV2CoordinatorTimeline = vi.fn<CoordinatorPlannerPageArgs['getOrderV2CoordinatorTimeline']>().mockResolvedValue(makeCoordinatorTimeline()),
  createRealtimeConnection = makeFakeRealtime().create,
}: {  todayOverrideIso?: string
  listOrderV2CoordinatorBoard?: CoordinatorPlannerPageArgs['listOrderV2CoordinatorBoard']
  listWorkers?: CoordinatorPlannerPageArgs['listWorkers']
  getOrderV2?: CoordinatorPlannerPageArgs['getOrderV2']
  getOrderV2CoordinatorTimeline?: CoordinatorPlannerPageArgs['getOrderV2CoordinatorTimeline']
  createRealtimeConnection?: CoordinatorPlannerPageArgs['createRealtimeConnection']
}) {
  const state = useCoordinatorPlannerPage({
    todayOverrideIso,
    listOrderV2CoordinatorBoard,
    listWorkers,
    getOrderV2,
    getOrderV2CoordinatorTimeline,
    createRealtimeConnection,
  })

  return (
    <div>
      <div data-testid="anchor-iso">{state.anchorIso}</div>
      <div data-testid="today-iso">{state.todayIso}</div>
      <div data-testid="active-filter">{state.activeFilter}</div>
      <div data-testid="error">{state.error ?? ''}</div>
      <div data-testid="selected-order-id">{state.resolvedSelectedOrderId}</div>
      <div data-testid="details-order-id">{state.selectedOrderForPanel?.orderId ?? ''}</div>
      <div data-testid="action-step-id">{state.detailsVm.action?.activeStepId ?? ''}</div>
      <div data-testid="scroll-iso">{state.scrollRequest?.iso ?? ''}</div>
      <div data-testid="first-foreman-lane-id">{state.firstForemanLaneId ?? ''}</div>
      <div data-testid="planner-day-count">{String(state.plannerVm.days.length)}</div>
      <button
        type="button"
        data-testid="toggle-invoices"
        onClick={() => state.selectFilter('invoices')}
      >
        invoices
      </button>
      <button
        type="button"
        data-testid="select-order-2"
        onClick={() => state.selectOrder('order-2')}
      >
        select order 2
      </button>
      <button
        type="button"
        data-testid="scroll-day"
        onClick={() => state.requestScrollToDay('2026-03-10')}
      >
        scroll day
      </button>
      <button
        type="button"
        data-testid="next-anchor"
        onClick={() => state.changeAnchor(addDays(state.anchorIso, 14))}
      >
        next anchor
      </button>
    </div>
  )
}

test('loads board data, resolves selected order and handles filter, selection and anchor changes', async () => {
  const listOrderV2CoordinatorBoard = vi.fn<CoordinatorPlannerPageArgs['listOrderV2CoordinatorBoard']>().mockResolvedValue([
    makeBoardItem(),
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
  const getOrderV2 = vi
    .fn<CoordinatorPlannerPageArgs['getOrderV2']>()
    .mockResolvedValueOnce(makeOrderState())
    .mockResolvedValueOnce(makeOrderState({ orderId: 'order-2', orderNumber: 'ZLV2-2', executionDate: '2026-03-10' }))
  const getOrderV2CoordinatorTimeline = vi
    .fn<CoordinatorPlannerPageArgs['getOrderV2CoordinatorTimeline']>()
    .mockResolvedValueOnce(makeCoordinatorTimeline())
    .mockResolvedValueOnce(makeCoordinatorTimeline({
      orderId: 'order-2',
      orderNumber: 'ZLV2-2',
      activeStepId: 'paymentClose',
      businessStatus: 'FakturaWystawiona',
    }))

  render(
    <UseCoordinatorPlannerPageHarness
      listOrderV2CoordinatorBoard={listOrderV2CoordinatorBoard}
      getOrderV2={getOrderV2}
      getOrderV2CoordinatorTimeline={getOrderV2CoordinatorTimeline}
    />,
  )

  await waitFor(() => expect(listOrderV2CoordinatorBoard).toHaveBeenCalledWith({ from: '2026-03-09', days: 14 }))
  await waitFor(() => expect(getOrderV2).toHaveBeenCalledWith('order-1'))
  await waitFor(() => expect(getOrderV2CoordinatorTimeline).toHaveBeenCalledWith('order-1'))

  expect(screen.getByTestId('today-iso')).toHaveTextContent('2026-03-09')
  expect(screen.getByTestId('anchor-iso')).toHaveTextContent('2026-03-09')
  expect(screen.getByTestId('selected-order-id')).toHaveTextContent('order-1')
  expect(screen.getByTestId('details-order-id')).toHaveTextContent('order-1')
  expect(screen.getByTestId('action-step-id')).toHaveTextContent('waitingForSpecialistData')
  expect(screen.getByTestId('planner-day-count')).toHaveTextContent('14')
  expect(screen.getByTestId('first-foreman-lane-id')).toHaveTextContent('lane-foreman-1')

  fireEvent.click(screen.getByTestId('toggle-invoices'))

  await waitFor(() => expect(screen.getByTestId('active-filter')).toHaveTextContent('invoices'))
  await waitFor(() => expect(getOrderV2).toHaveBeenCalledWith('order-2'))
  await waitFor(() => expect(getOrderV2CoordinatorTimeline).toHaveBeenCalledWith('order-2'))
  expect(screen.getByTestId('selected-order-id')).toHaveTextContent('order-2')
  await waitFor(() => expect(screen.getByTestId('action-step-id')).toHaveTextContent('paymentClose'))

  fireEvent.click(screen.getByTestId('scroll-day'))
  expect(screen.getByTestId('scroll-iso')).toHaveTextContent('2026-03-10')

  fireEvent.click(screen.getByTestId('next-anchor'))

  await waitFor(() => expect(listOrderV2CoordinatorBoard).toHaveBeenCalledWith({ from: '2026-03-23', days: 14 }))
  expect(screen.getByTestId('anchor-iso')).toHaveTextContent('2026-03-23')
})

test('refreshes the board live when an OrderChanged event arrives', async () => {
  const realtime = makeFakeRealtime()
  const listOrderV2CoordinatorBoard = vi
    .fn<CoordinatorPlannerPageArgs['listOrderV2CoordinatorBoard']>()
    .mockResolvedValue([makeBoardItem()])

  render(
    <UseCoordinatorPlannerPageHarness
      listOrderV2CoordinatorBoard={listOrderV2CoordinatorBoard}
      createRealtimeConnection={realtime.create}
    />,
  )

  await waitFor(() => expect(listOrderV2CoordinatorBoard).toHaveBeenCalledTimes(1))

  realtime.emit('order-1')

  await waitFor(() => expect(listOrderV2CoordinatorBoard).toHaveBeenCalledTimes(2))
})

test('exposes error state when board loading fails', async () => {
  const listOrderV2CoordinatorBoard = vi
    .fn<CoordinatorPlannerPageArgs['listOrderV2CoordinatorBoard']>()
    .mockRejectedValue(new Error('boom'))

  render(<UseCoordinatorPlannerPageHarness listOrderV2CoordinatorBoard={listOrderV2CoordinatorBoard} />)

  await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('ordersV2.planning.error'))
  expect(screen.getByTestId('selected-order-id')).toHaveTextContent('')
  expect(screen.getByTestId('details-order-id')).toHaveTextContent('')
})
