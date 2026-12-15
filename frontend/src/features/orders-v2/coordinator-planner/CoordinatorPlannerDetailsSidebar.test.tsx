import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  CoordinatorPlannerDetailsContent,
  CoordinatorPlannerDetailsDialog,
} from './CoordinatorPlannerDetailsSidebar'
import { buildDetailsVm } from './coordinatorPlannerDetailsVm'
import type { OrdersV2CoordinatorPlannerItem, OrdersV2CoordinatorTimeline, OrdersV2State } from '../ordersV2Api'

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
          complete: true,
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
    orderId: 'order-2',
    orderNumber: 'ZLV2-2',
    businessStatus: 'DoUzupelnienia',
    formStage: 'ZbieranieInformacji',
    activeStepId: 'crewAssignment',
    steps: [
      { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
      { stepId: 'warehouseObjects', status: 'complete', blockers: [] },
      { stepId: 'estimate', status: 'complete', blockers: [] },
      { stepId: 'crewAssignment', status: 'active', blockers: [] },
    ],
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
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
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
      dataComplete: false,
      estimatedAmount: '1200',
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

describe('CoordinatorPlannerDetailsContent', () => {
  test('renders selected order summary and planner action card', () => {
    const order = makeOrderState({ orderId: 'order-2', orderNumber: 'ZLV2-2' })
    const detailsVm = buildDetailsVm(makeCoordinatorTimeline())

    render(
      <MemoryRouter>
        <CoordinatorPlannerDetailsContent
          t={(key) => key}
          order={order}
          previewItem={makeBoardItem({ orderId: 'order-2', orderNumber: 'ZLV2-2' })}
          detailsVm={detailsVm}
          loading={false}
          onPrimaryAction={vi.fn()}
        />
      </MemoryRouter>,
    )

    const panel = screen.getByTestId('orders-v2-coordinator-planner-details')
    expect(within(panel).getByTestId('orders-v2-coordinator-planner-focus-summary')).toHaveTextContent('ZLV2-2')
    expect(within(panel).getByTestId('orders-v2-coordinator-planner-focus-next-step')).toHaveTextContent(
      detailsVm.action?.titleKey ?? '',
    )
    expect(within(panel).getByTestId('orders-v2-coordinator-planner-action-card')).toBeInTheDocument()
    expect(within(panel).queryByTestId('orders-v2-coordinator-command-center')).not.toBeInTheDocument()
    expect(within(panel).getByTestId('orders-v2-coordinator-planner-open-order')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-2',
    )
  })

  test('shows empty state when nothing is selected and sidebar is not loading', () => {
    render(
      <MemoryRouter>
        <CoordinatorPlannerDetailsContent
          t={(key) => key}
          order={null}
          previewItem={null}
          detailsVm={buildDetailsVm(null)}
          loading={false}
          onPrimaryAction={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('ordersV2.coordinatorPlanner.detailsEmpty')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-command-center')).not.toBeInTheDocument()
  })

  test('renders inside centered dialog with stable modal test id', () => {
    const order = makeOrderState({ orderId: 'order-2', orderNumber: 'ZLV2-2' })
    const detailsVm = buildDetailsVm(makeCoordinatorTimeline())

    render(
      <MemoryRouter>
        <CoordinatorPlannerDetailsDialog
          t={(key) => key}
          open
          onOpenChange={vi.fn()}
          order={order}
          previewItem={makeBoardItem({ orderId: 'order-2', orderNumber: 'ZLV2-2' })}
          detailsVm={detailsVm}
          loading={false}
          onPrimaryAction={vi.fn()}
        />
      </MemoryRouter>,
    )

    const modal = screen.getByTestId('orders-v2-coordinator-planner-details-modal')
    expect(modal).toBeInTheDocument()
    expect(within(modal).getByTestId('orders-v2-coordinator-planner-details')).toBeInTheDocument()
    expect(within(modal).getByTestId('orders-v2-coordinator-planner-focus-summary')).toHaveTextContent('ZLV2-2')
    expect(within(modal).getByRole('button', { name: 'Zamknij' })).toBeInTheDocument()
  })
})
