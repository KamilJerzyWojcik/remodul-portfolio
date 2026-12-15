import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'
import {
  approveOrderV2SignedModernizationProtocol,
  decideOrderV2ForemanAfterDecision,
  decideOrderV2ForemanBeforeDecision,
  downloadOrderV2GeneratedWorkDocumentationPdf,
  downloadOrderV2SignedModernizationProtocolPackage,
  generateOrderV2GeneratedWorkDocumentationPdf,
  generateOrderV2ModernizationProtocol,
  getOrderV2Documents,
  listWarehouseDeliveryObjectCatalog,
  listWorkers,
  replaceOrderV2WarehouseDeliveryObjects,
  updateOrderV2Stage,
  type OrdersV2CoordinatorModernizationProtocolSnapshot,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2DocumentsManifest,
  type OrdersV2Worker,
} from '../ordersV2Api'
import {
  CrewAssignmentStep,
  EstimateStep,
  WorkDocumentationReviewStep,
  WarehouseObjectsStep,
  WaitingForSpecialistDataStep,
} from './CoordinatorFlowSteps'
import { COORDINATOR_FLOW_STEP_IDS } from './coordinatorFlowModel'

vi.mock('../ordersV2Api', async () => {
  const actual = await vi.importActual<typeof import('../ordersV2Api')>('../ordersV2Api')
  return {
    ...actual,
    approveOrderV2SignedModernizationProtocol: vi.fn(),
    approveOrderV2WorkDocumentation: vi.fn(),
    generateOrderV2ModernizationProtocol: vi.fn(),
    assignOrderV2Subcontractor: vi.fn(),
    decideOrderV2ForemanAfterDecision: vi.fn(),
    decideOrderV2ForemanBeforeDecision: vi.fn(),
    decideOrderV2Exception: vi.fn(),
    downloadOrderV2GeneratedWorkDocumentationPdf: vi.fn().mockResolvedValue({
      blob: new Blob(['pdf'], { type: 'application/pdf' }),
      fileName: 'work-documentation.pdf',
    }),
    downloadOrderV2SignedModernizationProtocolPackage: vi.fn().mockResolvedValue({
      blob: new Blob(['signed'], { type: 'application/pdf' }),
      fileName: 'signed-modernization-protocol.pdf',
    }),
    generateOrderV2GeneratedWorkDocumentationPdf: vi.fn(),
    getOrderV2Documents: vi.fn(),
    listWarehouseDeliveryObjectCatalog: vi.fn().mockResolvedValue([
      { name: 'Regały suche', defaultQuantity: 1 },
      { name: 'Kawomat', defaultQuantity: 1 },
    ]),
    listSubcontractors: vi.fn().mockResolvedValue([
      {
        subcontractorId: 'sub-1',
        firstName: 'Ala',
        lastName: 'Partner',
        phone: '',
        email: '',
        isActive: true,
      },
    ]),
    listWorkers: vi.fn().mockResolvedValue([
      {
        workerId: 'worker-1',
        subcontractorId: null,
        firstName: 'Jan',
        lastName: 'Monter',
        phone: '',
        email: '',
        isActive: true,
      },
      {
        workerId: 'worker-2',
        subcontractorId: null,
        firstName: 'Ola',
        lastName: 'Monter',
        phone: '',
        email: '',
        isActive: true,
      },
    ]),
    replaceOrderV2WarehouseDeliveryObjects: vi.fn(),
    transitionOrderV2: vi.fn(),
    updateOrderV2Stage: vi.fn(),
  }
})

vi.mock('../../../shared/api/fileDownload', async () => {
  const actual = await vi.importActual<typeof import('../../../shared/api/fileDownload')>(
    '../../../shared/api/fileDownload',
  )
  return {
    ...actual,
    saveBlobAsFile: vi.fn(),
  }
})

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
    decisionItems: [],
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
      warehouseTransportRequired: true,
      itemsToWarehouse: 'Agregat',
      warehousemanId: 'worker-1',
      warehousemanName: 'Jan Magazynier',
      warehouseRequestedObjects: [],
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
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
      foremanWorkflowStatus: 'GOTOWA_DO_STARTU',
      workDocumentationReadyForSealing: false,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: null,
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

function makeDocumentsManifest(
  overrides?: Partial<OrdersV2DocumentsManifest['items'][number]>,
): OrdersV2DocumentsManifest {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    location: 'Poznan',
    executionDate: '2026-03-10',
    items: [
      {
        documentKey: 'signed-current',
        category: 'modernizationProtocol',
        title: 'Podpisany pakiet protokolu partnera',
        fileName: 'signed-modernization-protocol.pdf',
        status: 'available',
        createdAt: '2026-03-10T12:00:00Z',
        sourceRole: 'Partner',
        downloadKind: 'signedModernizationProtocolPackage',
        technology: null,
        submissionId: null,
        ...overrides,
      },
    ],
  }
}

function t(key: string) {
  return key
}

function renderStep(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

const baseProps = {
  orderId: 'order-1',
  overviewHref: '/orders-v2/orders/order-1/overview',
  workDocumentationHref: '/orders-v2/orders/order-1/work-documentation',
  t,
  onTimelineChanged: vi.fn().mockResolvedValue(undefined),
}

function makeWorker(overrides: Partial<OrdersV2Worker> & { workerId: string }): OrdersV2Worker {
  return {
    subcontractorId: null,
    firstName: 'Jan',
    lastName: 'Monter',
    phone: '',
    email: '',
    isActive: true,
    ...overrides,
  }
}

describe('CoordinatorFlowSteps', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getOrderV2Documents).mockResolvedValue(makeDocumentsManifest())
    vi.mocked(downloadOrderV2SignedModernizationProtocolPackage).mockResolvedValue({
      blob: new Blob(['signed'], { type: 'application/pdf' }),
      fileName: 'signed-modernization-protocol.pdf',
    })
  })

  test('waiting step shows activity description from specialist context', () => {
    renderStep(<WaitingForSpecialistDataStep {...baseProps} timeline={makeTimeline()} />)

    const step = screen.getByTestId('coordinator-flow-step-waiting')
    expect(step).toHaveTextContent('ordersV2.coordinatorFlow.labels.activityDescription')
    expect(step).toHaveTextContent('ordersV2.technical.activityDescriptionOptions.liquidation')
  })

  test('estimate step renders only estimate fields and exposes summary plus inline validation', () => {
    renderStep(<EstimateStep {...baseProps} timeline={makeTimeline()} />)

    expect(screen.getByTestId('coordinator-flow-step-estimate')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-estimated-amount')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-collect-gas-for-cro')).toBeInTheDocument()
    expect(screen.queryByText('ordersV2.details.stage2Crew.collectGas.hint')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-list')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-warehouse-object-0')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-flow-estimate-save'))

    expect(screen.getByTestId('coordinator-flow-validation-summary')).toHaveTextContent(
      'ordersV2.coordinatorFlow.validation.summary',
    )
    expect(screen.getByText('ordersV2.coordinatorFlow.estimate.errors.amountRequired')).toBeInTheDocument()
  })

  test('estimate step lets coordinator mark CRO gas collection and persists the requirement', async () => {
    renderStep(<EstimateStep {...baseProps} timeline={makeTimeline()} />)

    fireEvent.change(screen.getByTestId('coordinator-flow-estimated-amount'), {
      target: { value: '1800' },
    })
    fireEvent.click(screen.getByTestId('coordinator-flow-collect-gas-for-cro'))
    fireEvent.click(screen.getByTestId('coordinator-flow-estimate-save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-1', 'ZbieranieInformacji', {
      estimatedAmount: '1800',
      collectGasForCro: true,
    }))
  })

  test('warehouse step keeps its validation scoped to warehouse object rows', () => {
    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline()} />)

    expect(screen.getByTestId('coordinator-flow-step-warehouse-objects')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-step-instruction')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-warehouse-items-empty')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-estimated-amount')).not.toBeInTheDocument()

    // Add an empty custom row to trigger nameRequired validation.
    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-add'))
    expect(screen.getByTestId('coordinator-flow-warehouse-object-0')).toHaveValue('')

    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-save'))

    expect(screen.getByTestId('coordinator-flow-validation-summary')).toHaveTextContent(
      'ordersV2.coordinatorFlow.validation.summary',
    )
    expect(screen.getByText('ordersV2.coordinatorFlow.warehouseObjects.errors.nameRequired')).toBeInTheDocument()
  })

  test('warehouse step shows specialist warehouse context without prefilling object rows', () => {
    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        itemsToWarehouse: '2 regaly biale, lada, komplet wieszakow do strefy A',
        warehouseRequestedObjects: [],
      },
    })} />)

    expect(screen.getByTestId('coordinator-flow-warehouse-specialist-context')).toHaveTextContent(
      '2 regaly biale, lada, komplet wieszakow do strefy A',
    )
    expect(screen.getByTestId('coordinator-flow-warehouse-items-empty')).toBeInTheDocument()
  })

  test('warehouse step surfaces specialist draft banner and confirms list with single click when unchanged', async () => {
    vi.mocked(listWarehouseDeliveryObjectCatalog).mockResolvedValueOnce([
      { name: 'Regały suche', defaultQuantity: 1 },
    ])

    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        warehouseRequestedObjects: [
          { name: 'Regały suche', quantity: 2 },
        ],
      },
    })} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-warehouse-draft-banner')).toBeInTheDocument())
    expect(screen.getByTestId('coordinator-flow-warehouse-save')).toHaveTextContent(
      'ordersV2.coordinatorFlow.warehouseObjects.confirmSpecialistDraft',
    )

    // Open catalog popover to access catalog options.
    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-add-catalog'))
    const catalogButton = await screen.findByTestId('coordinator-flow-warehouse-catalog-option-0')
    expect(catalogButton).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(catalogButton)

    await waitFor(() => expect(screen.queryByTestId('coordinator-flow-warehouse-draft-banner')).not.toBeInTheDocument())
    expect(screen.getByTestId('coordinator-flow-warehouse-save')).toHaveTextContent(
      'ordersV2.coordinatorFlow.actions.saveAndContinue',
    )
  })

  test('warehouse step hides draft banner when specialist did not propose any list', () => {
    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        itemsToWarehouse: 'Free text only, no catalog picks',
        warehouseRequestedObjects: [],
      },
    })} />)

    expect(screen.queryByTestId('coordinator-flow-warehouse-draft-banner')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-warehouse-save')).toHaveTextContent(
      'ordersV2.coordinatorFlow.actions.saveAndContinue',
    )
  })

  test('warehouse step starts from specialist checklist and increments catalog duplicates', async () => {
    vi.mocked(listWarehouseDeliveryObjectCatalog).mockResolvedValueOnce([
      { name: 'Regały suche', defaultQuantity: 1 },
      { name: 'Kawomat', defaultQuantity: 1 },
    ])

    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        itemsToWarehouse: 'Specjalista opisuje regaly',
        warehouseRequestedObjects: [
          { name: 'Regały suche', quantity: 3 },
        ],
      },
    })} />)

    expect(screen.getByTestId('coordinator-flow-warehouse-specialist-context')).toHaveTextContent(
      'Specjalista opisuje regaly',
    )
    expect(screen.getByTestId('coordinator-flow-warehouse-specialist-requested')).toHaveTextContent('Regały suche')
    expect(screen.getByTestId('coordinator-flow-warehouse-specialist-requested')).toHaveTextContent('3')
    expect(screen.getByTestId('coordinator-flow-warehouse-object-0')).toHaveValue('Regały suche')
    expect(screen.getByTestId('coordinator-flow-warehouse-object-quantity-0')).toHaveValue(3)

    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-add-catalog'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-warehouse-catalog-option-0')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-catalog-option-0'))

    expect(screen.getByTestId('coordinator-flow-warehouse-object-quantity-0')).toHaveValue(4)
    expect(screen.getAllByTestId(/^coordinator-flow-warehouse-row-\d+$/)).toHaveLength(1)
    expect(screen.getByTestId('coordinator-flow-warehouse-generated-count')).toHaveTextContent('4')

    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-save'))

    await waitFor(() => expect(replaceOrderV2WarehouseDeliveryObjects).toHaveBeenCalledWith('order-1', [
      { name: 'Regały suche', quantity: 4, transportToWarehouse: true },
    ]))
  })

  test('warehouse step restores saved disposal destination and resaves mixed rows unchanged', async () => {
    renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      coordinatorSnapshot: {
        ...makeTimeline().coordinatorSnapshot,
        warehouseDeliveryObjects: [
          {
            objectId: 'object-warehouse-1',
            name: 'Klimatyzacja',
            tag: 'Magazyn klienta',
            status: 'Do wysyłki (magazyn klienta)',
            sequence: 1,
            transportToWarehouse: true,
          },
          {
            objectId: 'object-disposal-1',
            name: 'Regały suche 1/2',
            tag: 'Utylizacja',
            status: 'Do utylizacji',
            sequence: 2,
            transportToWarehouse: false,
          },
        ],
      },
    })} />)

    expect(screen.getByTestId('coordinator-flow-warehouse-object-0')).toHaveValue('Klimatyzacja')
    expect(screen.getByTestId('coordinator-flow-warehouse-object-1')).toHaveValue('Regały suche 1/2')
    const generatedCount = screen.getByTestId('coordinator-flow-warehouse-generated-count')
    expect(generatedCount).toHaveTextContent('1')
    expect(generatedCount).toHaveTextContent('ordersV2.coordinatorFlow.warehouseObjects.disposalCountSuffix')

    fireEvent.click(screen.getByTestId('coordinator-flow-warehouse-save'))

    await waitFor(() => expect(replaceOrderV2WarehouseDeliveryObjects).toHaveBeenCalledWith('order-1', [
      {
        objectId: 'object-warehouse-1',
        name: 'Klimatyzacja',
        quantity: 1,
        transportToWarehouse: true,
      },
      {
        objectId: 'object-disposal-1',
        name: 'Regały suche 1/2',
        quantity: 1,
        transportToWarehouse: false,
      },
    ]))
  })

  test('warehouse step passes axe-core a11y checks with mixed warehouse/disposal rows', async () => {
    const { default: axe } = await import('axe-core')
    vi.mocked(listWarehouseDeliveryObjectCatalog).mockResolvedValueOnce([
      { name: 'Regały suche', defaultQuantity: 1 },
      { name: 'Kawomat', defaultQuantity: 1 },
    ])

    const { container } = renderStep(<WarehouseObjectsStep {...baseProps} timeline={makeTimeline({
      specialistSnapshot: {
        ...makeTimeline().specialistSnapshot,
        warehouseRequestedObjects: [
          { name: 'Klimatyzacja', quantity: 2, transportToWarehouse: true },
          { name: 'Regały suche', quantity: 3, transportToWarehouse: false },
        ],
      },
    })} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-warehouse-items-table')).toBeInTheDocument())

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
        region: { enabled: false },
      },
    })
    expect(results.violations).toEqual([])
  }, 10_000)

  test('crew assignment step validates only crew choices', async () => {
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-selected-crew-panel')).toBeInTheDocument())

    expect(screen.queryByTestId('coordinator-flow-worker-list')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-foreman-select')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-estimated-amount')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-warehouse-object-0')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-flow-crew-save'))

    expect(screen.getByTestId('coordinator-flow-validation-summary')).toHaveTextContent(
      'ordersV2.coordinatorFlow.validation.summary',
    )
    expect(screen.getByText('ordersV2.coordinatorFlow.crew.errors.foremanRequired')).toBeInTheDocument()
    expect(screen.getByText('ordersV2.coordinatorFlow.crew.errors.workersRequired')).toBeInTheDocument()
  })

  test('crew assignment uses selected workers as the foreman source and persists the highlighted foreman', async () => {
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-card-worker-1')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-1'))

    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-1')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-crew-summary')).toHaveTextContent('Jan Monter')

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-2'))
    expect(screen.queryByTestId('coordinator-flow-worker-set-foreman-worker-2')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-choice-worker-2'))

    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-2')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-foreman-badge-worker-1')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-done'))

    fireEvent.click(screen.getByTestId('coordinator-flow-crew-save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-1', 'ZbieranieInformacji', {
      estimatedAmount: '',
      collectGasForCro: false,
      foremanWorkerId: 'worker-2',
      workerIds: ['worker-1', 'worker-2'],
      subcontractorId: '',
    }))
  })

  test('crew assignment can choose an unselected worker as foreman without a large foreman CTA', async () => {
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline({
      coordinatorSnapshot: {
        ...makeTimeline().coordinatorSnapshot,
        croRequired: true,
      },
    })} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-card-worker-2')).toBeInTheDocument())

    expect(screen.queryByTestId('coordinator-flow-worker-set-foreman-worker-2')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-choice-worker-2'))

    expect(screen.getByTestId('coordinator-flow-selected-worker-worker-2')).toHaveTextContent('Ola Monter')
    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-2')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-done'))

    fireEvent.click(screen.getByTestId('coordinator-flow-crew-save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-1', 'ZbieranieInformacji', {
      estimatedAmount: '',
      collectGasForCro: true,
      foremanWorkerId: 'worker-2',
      workerIds: ['worker-2'],
      subcontractorId: '',
    }))
  })

  test('crew assignment keeps unsaved sheet selections when the timeline refreshes', async () => {
    const view = renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-card-worker-1')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-1'))
    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-2'))
    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-choice-worker-2'))

    view.rerender(
      <MemoryRouter>
        <CrewAssignmentStep
          {...baseProps}
          timeline={makeTimeline()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('coordinator-flow-selected-worker-worker-1')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-selected-worker-worker-2')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-2')).toBeInTheDocument()
  })

  test('crew assignment filters a large worker list by name, email and phone', async () => {
    const workers = Array.from({ length: 100 }, (_, index) => makeWorker({
      workerId: `worker-${index + 1}`,
      firstName: `Skala${index + 1}`,
      lastName: 'Worker',
      phone: `+48 700 200 ${String(index + 1).padStart(3, '0')}`,
      email: `skala${index + 1}@example.com`,
    }))
    workers.push(makeWorker({
      workerId: 'worker-target',
      firstName: 'Marta',
      lastName: 'Kierownik',
      phone: '+48 501 222 333',
      email: 'marta.szybka@example.com',
    }))
    vi.mocked(listWorkers).mockResolvedValueOnce(workers)

    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-search')).toBeInTheDocument())

    fireEvent.change(screen.getByTestId('coordinator-flow-worker-search'), { target: { value: 'marta szybka' } })

    expect(screen.getByTestId('coordinator-flow-worker-card-worker-target')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-card-worker-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-worker-results-count')).toHaveTextContent('1')

    fireEvent.change(screen.getByTestId('coordinator-flow-worker-search'), { target: { value: '501 222' } })

    expect(screen.getByTestId('coordinator-flow-worker-card-worker-target')).toBeInTheDocument()
  })

  test('crew assignment keeps selected crew and foreman visible while the candidate list is filtered', async () => {
    vi.mocked(listWorkers).mockResolvedValueOnce([
      makeWorker({ workerId: 'worker-1', firstName: 'Jan', lastName: 'Monter' }),
      makeWorker({ workerId: 'worker-2', firstName: 'Ola', lastName: 'Monter' }),
    ])
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-card-worker-1')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-1'))
    fireEvent.change(screen.getByTestId('coordinator-flow-worker-search'), { target: { value: 'Ola' } })

    expect(screen.queryByTestId('coordinator-flow-worker-card-worker-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-selected-crew-panel')).toHaveTextContent('Jan Monter')
    expect(screen.getByTestId('coordinator-flow-selected-worker-worker-1')).toHaveTextContent('Jan Monter')
    expect(screen.getByTestId('coordinator-flow-foreman-slot')).toHaveTextContent('Jan Monter')
    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-1')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-done'))
    expect(screen.queryByTestId('coordinator-flow-worker-list')).not.toBeInTheDocument()
  })

  test('crew assignment opens the worker sheet from the empty summary and shows no matching workers', async () => {
    vi.mocked(listWorkers).mockResolvedValueOnce([
      makeWorker({ workerId: 'worker-1', firstName: 'Jan', lastName: 'Monter' }),
    ])
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    expect(screen.getByTestId('coordinator-flow-selected-crew-panel')).toHaveTextContent(
      'ordersV2.coordinatorFlow.crew.emptySelectedCrew',
    )
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-search')).toBeInTheDocument())

    fireEvent.change(screen.getByTestId('coordinator-flow-worker-search'), { target: { value: 'Nieistniejacy' } })

    expect(screen.getByTestId('coordinator-flow-worker-no-results')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-card-worker-1')).not.toBeInTheDocument()
  })

  test('crew assignment hides worker builder when coordinator delegates to a subcontractor', async () => {
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-selected-crew-panel')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('coordinator-flow-crew-mode-subcontractor'))

    expect(screen.getByTestId('coordinator-flow-subcontractor-select')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-list')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-selected-crew-panel')).not.toBeInTheDocument()
  })

  test('crew assignment moves foreman to the next selected worker after removing the current foreman', async () => {
    renderStep(<CrewAssignmentStep {...baseProps} timeline={makeTimeline()} />)

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-crew-edit-open')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('coordinator-flow-crew-edit-open'))
    await waitFor(() => expect(screen.getByTestId('coordinator-flow-worker-card-worker-1')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-1'))
    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-2'))
    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-choice-worker-2'))
    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-2'))

    expect(screen.getByTestId('coordinator-flow-worker-foreman-badge-worker-1')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-worker-foreman-badge-worker-2')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-flow-worker-toggle-worker-1'))

    expect(screen.queryByTestId('coordinator-flow-worker-foreman-badge-worker-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-crew-summary')).toHaveTextContent(
      'ordersV2.coordinatorFlow.crew.noForeman',
    )
  })

  test('workDocumentation review step exposes workDocumentation actions without invoice or payment controls', () => {
    renderStep(<WorkDocumentationReviewStep {...baseProps} timeline={makeTimeline()} />)

    expect(screen.getByTestId('coordinator-flow-step-work-documentation-review')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-step-instruction')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-open-work-documentation')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-work-documentation-status-steps')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-current-pdf-card')).toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-mark-invoice-issued')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-close-order')).not.toBeInTheDocument()
    expect(screen.queryByText(/\bK[123]\b/)).not.toBeInTheDocument()
  })

  test('workDocumentation review step blocks workDocumentation actions until foreman data and current PDF are ready', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          executionStartedAt: '2026-03-10T08:00:00Z',
          executionDoneAt: null,
          foremanWorkflowStatus: 'W_REALIZACJI',
          workDocumentationReadyForSealing: false,
          generatedWorkDocumentationPdf: null,
          workDocumentationApproval: null,
          sealedWorkDocumentationPdf: null,
        },
      })}
    />)

    expect(screen.getByText('ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWork')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()
  })

  test('workDocumentation review step keeps execution close blocked until signed partner protocol is approved', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          foremanWorkflowStatus: 'ZAMKNIETA',
          workDocumentationReadyForSealing: true,
          generatedWorkDocumentationPdf: {
            fileName: 'work-documentation.pdf',
            generatedAtUtc: '2026-03-10T09:00:00Z',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
          workDocumentationApproval: {
            state: 'approved',
            approvedAtUtc: '2026-03-10T09:30:00Z',
            isValid: true,
          },
          sealedWorkDocumentationPdf: null,
          modernizationProtocol: makeProtocolSnapshot({
            state: 'signed-pending-review',
            generatedFileName: 'protocol.pdf',
            generatedAtUtc: '2026-03-10T09:40:00Z',
            signedFileName: 'signed-protocol.pdf',
            signedSubmittedAtUtc: '2026-03-10T10:00:00Z',
            lastUpdatedAtUtc: '2026-03-10T10:00:00Z',
          }),
        },
      })}
    />)

    expect(screen.getByText('ordersV2.coordinatorFlow.workDocumentation.blockers.approveModernizationProtocol')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()
  })

  test('workDocumentation review step exposes start-work decision while blocking workDocumentation actions', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T08:00:00Z',
          foremanWorkflow: {
            before: {
              status: 'pending_review',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: null,
              decidedByRole: null,
              decisionNote: null,
            },
            during: {
              status: 'blocked',
              objectsCount: 0,
              croStatus: 'not_required',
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
            blockers: ['FOREMAN_BEFORE_DECISION_REQUIRED'],
          },
        },
      })}
    />)

    const decisionPanel = screen.getByTestId('coordinator-flow-active-decision-panel')
    expect(decisionPanel).toHaveTextContent('ordersV2.coordinatorFlow.workDocumentation.decision.title')
    expect(within(decisionPanel).getByTestId('coordinator-flow-foreman-before-card')).toBeInTheDocument()
    expect(within(decisionPanel).getByTestId('coordinator-flow-foreman-before-approve')).toBeInTheDocument()
    expect(within(decisionPanel).getByTestId('coordinator-flow-foreman-before-reject')).toBeInTheDocument()
    expect(within(decisionPanel).queryByTestId('coordinator-flow-foreman-during-card')).not.toBeInTheDocument()
    expect(within(decisionPanel).queryByTestId('coordinator-flow-foreman-after-card')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-work-documentation-evidence-details')).not.toHaveAttribute('open')
    expect(screen.getByText('ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()

    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-before-approve'))

    await waitFor(() => expect(decideOrderV2ForemanBeforeDecision).toHaveBeenCalledWith('order-1', {
      decision: 'approved',
    }))
    expect(baseProps.onTimelineChanged).toHaveBeenCalled()
  })

  test('workDocumentation review step requires a correction note before rejecting after-work evidence', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T08:00:00Z',
          foremanWorkflow: {
            before: {
              status: 'approved',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: '2026-03-10T08:25:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            during: {
              status: 'complete',
              objectsCount: 2,
              croStatus: 'complete',
              croQuantityKg: '12.5',
              completedAt: '2026-03-10T10:30:00Z',
            },
            after: {
              status: 'pending_review',
              photosCount: 2,
              submittedAt: '2026-03-10T11:00:00Z',
              decidedAt: null,
              decidedByRole: null,
              decisionNote: null,
            },
            blockers: ['FOREMAN_AFTER_DECISION_REQUIRED'],
          },
        },
      })}
    />)

    const decisionPanel = screen.getByTestId('coordinator-flow-active-decision-panel')
    expect(within(decisionPanel).getByTestId('coordinator-flow-foreman-after-card')).toBeInTheDocument()
    expect(within(decisionPanel).queryByTestId('coordinator-flow-foreman-before-card')).not.toBeInTheDocument()
    expect(within(decisionPanel).queryByTestId('coordinator-flow-foreman-during-card')).not.toBeInTheDocument()

    const demolitionCroStep = screen.getByTestId('coordinator-flow-work-documentation-step-demolition-cro')
    expect(demolitionCroStep).toHaveTextContent('ordersV2.coordinatorFlow.workDocumentation.foreman.demolition')
    expect(demolitionCroStep).toHaveTextContent('ordersV2.coordinatorFlow.workDocumentation.foreman.cro')
    expect(demolitionCroStep).toHaveTextContent('ordersV2.coordinatorFlow.workDocumentation.foreman.duringStatus.complete')
    expect(demolitionCroStep).toHaveTextContent('ordersV2.coordinatorFlow.workDocumentation.foreman.croStatus.complete')

    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-after-reject'))

    expect(screen.getByTestId('coordinator-flow-validation-summary')).toHaveTextContent(
      'ordersV2.coordinatorFlow.validation.summary',
    )
    expect(screen.getByText('ordersV2.coordinatorFlow.workDocumentation.foreman.errors.noteRequired')).toBeInTheDocument()
    expect(decideOrderV2ForemanAfterDecision).not.toHaveBeenCalled()

    fireEvent.change(screen.getByTestId('coordinator-flow-foreman-after-note'), {
      target: { value: 'Brakuje zdjecia po sprzataniu.' },
    })
    fireEvent.click(screen.getByTestId('coordinator-flow-foreman-after-reject'))

    await waitFor(() => expect(decideOrderV2ForemanAfterDecision).toHaveBeenCalledWith('order-1', {
      decision: 'rejected',
      note: 'Brakuje zdjecia po sprzataniu.',
    }))
  })

  test('workDocumentation review step allows PDF generation after after-work approval despite foreman finalization blocker', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T08:00:00Z',
          foremanWorkflow: {
            before: {
              status: 'approved',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: '2026-03-10T08:25:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            during: {
              status: 'complete',
              objectsCount: 2,
              croStatus: 'complete',
              croQuantityKg: '12.5',
              completedAt: '2026-03-10T10:30:00Z',
            },
            after: {
              status: 'approved',
              photosCount: 2,
              submittedAt: '2026-03-10T11:00:00Z',
              decidedAt: '2026-03-10T11:10:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
          },
        },
      })}
    />)

    expect(screen.getByText('ordersV2.coordinatorFlow.workDocumentation.blockers.generateCurrentPdf')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeEnabled()
    expect(screen.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()

    fireEvent.click(screen.getByTestId('coordinator-flow-generate-work-documentation'))

    await waitFor(() => expect(generateOrderV2GeneratedWorkDocumentationPdf).toHaveBeenCalledWith('order-1'))
  })

  test('workDocumentation review step shows coordinator CRO blocker and CTA to CRO form', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T08:00:00Z',
          foremanWorkflow: {
            before: {
              status: 'approved',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: '2026-03-10T08:25:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            during: {
              status: 'complete',
              objectsCount: 2,
              croStatus: 'deferred_to_coordinator',
              croQuantityKg: null,
              croQuantityPresent: false,
              croNameplatePhotoPresent: false,
              croScaleWithCylinderPhotoPresent: false,
              completedAt: '2026-03-10T10:30:00Z',
            },
            after: {
              status: 'approved',
              photosCount: 2,
              submittedAt: '2026-03-10T11:00:00Z',
              decidedAt: '2026-03-10T11:10:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
          },
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-cro-action-callout')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.croCallout.title',
    )
    expect(screen.getByTestId('coordinator-flow-cro-action-link')).toHaveAttribute(
      'href',
      '/orders-v2/orders/order-1/work-documentation#cro',
    )
    expect(screen.getByTestId('coordinator-flow-cro-check-quantity')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.croCallout.missing',
    )
    expect(screen.getByTestId('coordinator-flow-cro-check-nameplate')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.croCallout.missing',
    )
    expect(screen.getByTestId('coordinator-flow-cro-check-scale')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.croCallout.missing',
    )
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-work-documentation-step-demolition-cro')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.stepSignals.actionRequired',
    )
  })

  test('workDocumentation review step hides CRO blocker after coordinator confirmation', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        businessStatus: 'WRealizacji',
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T08:00:00Z',
          foremanWorkflow: {
            before: {
              status: 'approved',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: '2026-03-10T08:25:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            during: {
              status: 'complete',
              objectsCount: 2,
              croStatus: 'confirmed_by_coordinator',
              croQuantityKg: '12.5',
              croQuantityPresent: true,
              croNameplatePhotoPresent: true,
              croScaleWithCylinderPhotoPresent: true,
              completedAt: '2026-03-10T10:30:00Z',
            },
            after: {
              status: 'approved',
              photosCount: 2,
              submittedAt: '2026-03-10T11:00:00Z',
              decidedAt: '2026-03-10T11:10:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
          },
        },
      })}
    />)

    expect(screen.queryByTestId('coordinator-flow-cro-action-callout')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeEnabled()
  })

  test('workDocumentation review step shows current PDF download action when generated PDF is current', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          foremanWorkflowStatus: 'ZAMKNIETA',
          generatedWorkDocumentationPdf: {
            fileName: 'work-documentation.pdf',
            generatedAtUtc: '2026-03-10T09:00:00Z',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-current-pdf-card')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentationStatus.generated.current',
    )
    expect(screen.getByTestId('coordinator-flow-download-current-pdf')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-flow-download-current-pdf'))

    await waitFor(() => expect(downloadOrderV2GeneratedWorkDocumentationPdf).toHaveBeenCalledWith('order-1'))
    expect(saveBlobAsFile).toHaveBeenCalled()
  })

  test('workDocumentation review step marks the panel busy and uses button loading while generating PDF', async () => {
    let resolveGenerate: (() => void) | undefined
    vi.mocked(generateOrderV2GeneratedWorkDocumentationPdf).mockReturnValueOnce(new Promise((resolve) => {
      resolveGenerate = () => resolve({
        fileName: 'work-documentation.pdf',
        generatedAtUtc: '2026-03-10T09:00:00Z',
        generatedByUserId: 'user-1',
        sourceFingerprint: 'fingerprint-1',
        isDraft: false,
        isStale: false,
        status: 'current',
      })
    }))

    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          foremanWorkflowStatus: 'ZAMKNIETA',
          generatedWorkDocumentationPdf: null,
        },
      })}
    />)

    fireEvent.click(screen.getByTestId('coordinator-flow-generate-work-documentation'))

    await waitFor(() => expect(screen.getByTestId('coordinator-flow-step-work-documentation-review')).toHaveAttribute('aria-busy', 'true'))
    expect(screen.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()

    resolveGenerate?.()
    await waitFor(() => expect(baseProps.onTimelineChanged).toHaveBeenCalled())
  })

  // Slice 5b — modernization protocol section is driven by the backend
  // snapshot projected onto executionSnapshot.modernizationProtocol.
  test('modernization protocol section renders not-generated state with single generate CTA', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: makeProtocolSnapshot({ state: 'not-generated' }),
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-modernization-protocol-section')).toBeInTheDocument()
    expect(screen.getByTestId('coordinator-flow-modernization-protocol-status')).toHaveTextContent(
      'ordersV2.coordinatorFlow.modernizationProtocol.status.notGenerated',
    )
    const generateButton = screen.getByTestId('coordinator-flow-modernization-protocol-generate')
    expect(generateButton).toHaveTextContent('ordersV2.coordinatorFlow.modernizationProtocol.generate')
    expect(screen.queryByTestId('coordinator-flow-modernization-protocol-approve')).not.toBeInTheDocument()
  })

  test('modernization protocol section explains disabled state when CRO is incomplete', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          foremanWorkflow: {
            before: {
              status: 'approved',
              photosCount: 3,
              submittedAt: '2026-03-10T08:20:00Z',
              decidedAt: '2026-03-10T08:25:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            during: {
              status: 'complete',
              objectsCount: 1,
              croStatus: 'deferred_to_coordinator',
              croQuantityKg: null,
              completedAt: '2026-03-10T10:30:00Z',
            },
            after: {
              status: 'approved',
              photosCount: 2,
              submittedAt: '2026-03-10T11:00:00Z',
              decidedAt: '2026-03-10T11:10:00Z',
              decidedByRole: 'Koordynator',
              decisionNote: null,
            },
            blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
          },
          generatedWorkDocumentationPdf: {
            fileName: 'work-documentation.pdf',
            generatedAtUtc: '2026-03-10T09:40:00Z',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
          workDocumentationApproval: {
            state: 'approved',
            approvedAtUtc: '2026-03-10T09:45:00Z',
            isValid: true,
          },
          modernizationProtocol: makeProtocolSnapshot({ state: 'not-generated' }),
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-modernization-protocol-generate')).toBeDisabled()
    expect(screen.getByTestId('coordinator-flow-modernization-protocol-generate-blocker')).toHaveTextContent(
      'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro',
    )
  })

  test('modernization protocol section shows awaiting-signature with regenerate CTA after generate', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: makeProtocolSnapshot({
            state: 'awaiting-signature',
            generatedFileName: 'protokol.pdf',
            generatedAtUtc: '2026-03-10T09:00:00Z',
            lastUpdatedAtUtc: '2026-03-10T09:00:00Z',
          }),
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-modernization-protocol-status')).toHaveTextContent(
      'ordersV2.coordinatorFlow.modernizationProtocol.status.awaitingSignature',
    )
    expect(screen.getByTestId('coordinator-flow-modernization-protocol-generate')).toHaveTextContent(
      'ordersV2.coordinatorFlow.modernizationProtocol.regenerate',
    )
    expect(screen.queryByTestId('coordinator-flow-modernization-protocol-approve')).not.toBeInTheDocument()
  })

  test('modernization protocol section reveals approve CTA in signed-pending-review state', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: makeProtocolSnapshot({
            state: 'signed-pending-review',
            generatedFileName: 'protokol.pdf',
            generatedAtUtc: '2026-03-10T09:00:00Z',
            signedFileName: 'signed.pdf',
            signedSubmittedAtUtc: '2026-03-10T10:00:00Z',
            lastUpdatedAtUtc: '2026-03-10T10:00:00Z',
          }),
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-modernization-protocol-status')).toHaveTextContent(
      'ordersV2.coordinatorFlow.modernizationProtocol.status.signedPendingReview',
    )
    const approveButton = screen.getByTestId('coordinator-flow-modernization-protocol-approve')
    expect(approveButton).toHaveTextContent('ordersV2.coordinatorFlow.modernizationProtocol.approve')

    fireEvent.click(approveButton)

    await waitFor(() => expect(approveOrderV2SignedModernizationProtocol).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(baseProps.onTimelineChanged).toHaveBeenCalled())
  })

  test('modernization protocol section hides regeneration after approval', () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: makeProtocolSnapshot({
            state: 'approved',
            generatedFileName: 'protokol.pdf',
            generatedAtUtc: '2026-03-10T09:00:00Z',
            signedFileName: 'signed.pdf',
            signedSubmittedAtUtc: '2026-03-10T10:00:00Z',
            approvedAtUtc: '2026-03-10T10:30:00Z',
            lastUpdatedAtUtc: '2026-03-10T10:30:00Z',
          }),
        },
      })}
    />)

    expect(screen.getByTestId('coordinator-flow-modernization-protocol-status')).toHaveTextContent(
      'ordersV2.coordinatorFlow.modernizationProtocol.status.approved',
    )
    expect(screen.queryByTestId('coordinator-flow-modernization-protocol-generate')).not.toBeInTheDocument()
    expect(screen.queryByTestId('coordinator-flow-modernization-protocol-approve')).not.toBeInTheDocument()
  })

  test('modernization protocol section triggers generate endpoint and reloads timeline', async () => {
    renderStep(<WorkDocumentationReviewStep
      {...baseProps}
      timeline={makeTimeline({
        activeStepId: 'workDocumentationReview',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          // FOREMAN_AFTER_NOT_APPROVED gate (task 14): generate is
          // disabled until the foreman K3 stage is approved. ZAMKNIETA
          // flips the snapshot fallback to all-approved.
          foremanWorkflowStatus: 'ZAMKNIETA',
          generatedWorkDocumentationPdf: {
            fileName: 'work-documentation.pdf',
            generatedAtUtc: '2026-03-10T09:40:00Z',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
          workDocumentationApproval: {
            state: 'approved',
            approvedAtUtc: '2026-03-10T09:45:00Z',
            isValid: true,
          },
          modernizationProtocol: makeProtocolSnapshot({ state: 'not-generated' }),
        },
      })}
    />)

    fireEvent.click(screen.getByTestId('coordinator-flow-modernization-protocol-generate'))

    await waitFor(() => expect(generateOrderV2ModernizationProtocol).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(baseProps.onTimelineChanged).toHaveBeenCalled())
  })
})

function makeProtocolSnapshot(
  overrides: Partial<OrdersV2CoordinatorModernizationProtocolSnapshot> & {
    state: OrdersV2CoordinatorModernizationProtocolSnapshot['state']
  },
): OrdersV2CoordinatorModernizationProtocolSnapshot {
  return {
    generatedFileName: null,
    generatedAtUtc: null,
    signedFileName: null,
    signedPackageKind: null,
    signedFilesCount: 0,
    signedSubmittedAtUtc: null,
    approvedAtUtc: null,
    lastUpdatedAtUtc: null,
    coordinatorComment: null,
    revisionRequestedAtUtc: null,
    ...overrides,
  }
}
