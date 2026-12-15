import { render, type RenderResult } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type {
  OrdersV2CoordinatorDataCollectionStageData,
  OrdersV2ForemanWorkflow,
  OrdersV2GeneratedWorkDocumentationPdf,
  OrdersV2HistoryItem,
  OrdersV2InitializationStageData,
  OrdersV2InvoiceStageData,
  OrdersV2State,
  OrdersV2StageData,
  OrdersV2TechnicalAdditionalAttachment,
  OrdersV2TechnicalStageData,
  OrdersV2WarehouseRequestedObject,
  OrdersV2ExecutionStageData,
} from './ordersV2Api'
import { OrdersV2DetailsPage } from './OrdersV2DetailsPage'

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? U[]
    : T[K] extends object | null | undefined
      ? DeepPartial<NonNullable<T[K]>> | T[K]
      : T[K]
}

type OrdersV2StateOverrides = Omit<Partial<OrdersV2State>, 'stageData'> & {
  stageData?: DeepPartial<OrdersV2StageData>
}

export const getOrderV2Mock = vi.fn()
export const listOrderV2HistoryMock = vi.fn()
export const getOrderV2ForemanWorkflowMock = vi.fn()
export const decideOrderV2ForemanBeforeMock = vi.fn()
export const downloadOrderV2ForemanMediaPreviewMock = vi.fn()
export const listSubcontractorsMock = vi.fn()
export const listWarehousemenMock = vi.fn()
export const listWarehouseDeliveryObjectCatalogMock = vi.fn()
export const listWorkersMock = vi.fn()
export const updateOrderV2StageMock = vi.fn()
export const transitionOrderV2Mock = vi.fn()
export const downloadOrderV2GeneratedWorkDocumentationPdfMock = vi.fn()
export const approveOrderV2WorkDocumentationMock = vi.fn()
export const uploadOrderV2TechnicalPdfMock = vi.fn()
export const downloadOrderV2TechnicalPdfMock = vi.fn()
export const listOrderWorkersMock = vi.fn()
export const completeOrderV2CrewMock = vi.fn()
export const assignOrderV2SubcontractorMock = vi.fn()
export const startRealtimeConnectionMock = vi.fn()
export const stopRealtimeConnectionMock = vi.fn()
export let mockOrdersRole: 'Specjalista' | 'Koordynator' | 'Podwykonawca' = 'Koordynator'
export let latestRealtimeHandler: ((event: { orderId?: string | null }) => void) | null = null

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Contractor',
      ordersRole: mockOrdersRole,
      accountId: 'acc-1',
      companyName: 'Test',
    },
  }),
}))

vi.mock('../auth/authErrors', () => ({
  isApiError: () => false,
}))

vi.mock('./ordersV2Api', () => ({
  getOrderV2: (...args: unknown[]) => getOrderV2Mock(...args),
  listOrderV2History: (...args: unknown[]) => listOrderV2HistoryMock(...args),
  getOrderV2ForemanWorkflow: (...args: unknown[]) => getOrderV2ForemanWorkflowMock(...args),
  decideOrderV2ForemanBeforeDecision: (...args: unknown[]) => decideOrderV2ForemanBeforeMock(...args),
  downloadOrderV2ForemanMediaPreview: (...args: unknown[]) => downloadOrderV2ForemanMediaPreviewMock(...args),
  listSubcontractors: (...args: unknown[]) => listSubcontractorsMock(...args),
  listWarehousemen: (...args: unknown[]) => listWarehousemenMock(...args),
  listWarehouseDeliveryObjectCatalog: (...args: unknown[]) => listWarehouseDeliveryObjectCatalogMock(...args),
  listWorkers: (...args: unknown[]) => listWorkersMock(...args),
  updateOrderV2Stage: (...args: unknown[]) => updateOrderV2StageMock(...args),
  listOrderWorkers: (...args: unknown[]) => listOrderWorkersMock(...args),
  transitionOrderV2: (...args: unknown[]) => transitionOrderV2Mock(...args),
  downloadOrderV2GeneratedWorkDocumentationPdf: (...args: unknown[]) => downloadOrderV2GeneratedWorkDocumentationPdfMock(...args),
  approveOrderV2WorkDocumentation: (...args: unknown[]) => approveOrderV2WorkDocumentationMock(...args),
  uploadOrderV2TechnicalPdf: (...args: unknown[]) => uploadOrderV2TechnicalPdfMock(...args),
  downloadOrderV2TechnicalPdf: (...args: unknown[]) => downloadOrderV2TechnicalPdfMock(...args),
  decideOrderV2Exception: vi.fn().mockResolvedValue({}),
  assignOrderV2Subcontractor: (...args: unknown[]) => assignOrderV2SubcontractorMock(...args),
  completeOrderV2Crew: (...args: unknown[]) => completeOrderV2CrewMock(...args),
}))

vi.mock('./realtime/ordersV2Realtime', () => ({
  createOrdersV2RealtimeConnection: () => ({
    start: (...args: unknown[]) => {
      latestRealtimeHandler = typeof args[1] === 'function' ? (args[1] as (event: { orderId?: string | null }) => void) : null
      return startRealtimeConnectionMock(...args)
    },
    startActorInbox: (...args: unknown[]) => {
      latestRealtimeHandler = typeof args[0] === 'function' ? (args[0] as (event: { orderId?: string | null }) => void) : null
      return startRealtimeConnectionMock(...args)
    },
    stop: (...args: unknown[]) => stopRealtimeConnectionMock(...args),
  }),
}))

export function setOrdersRole(role: 'Specjalista' | 'Koordynator' | 'Podwykonawca') {
  mockOrdersRole = role
}

export function makeGeneratedWorkDocumentationPdf(
  overrides: Partial<OrdersV2GeneratedWorkDocumentationPdf> = {},
): OrdersV2GeneratedWorkDocumentationPdf {
  return {
    fileName: 'generated-current.pdf',
    generatedAtUtc: '2026-03-15T10:30:00.000Z',
    generatedByUserId: 'coord-1',
    sourceFingerprint: 'fp-1',
    isDraft: false,
    isStale: false,
    status: 'current',
    ...overrides,
  }
}

export function makeInitializationStageData(
  overrides: DeepPartial<OrdersV2InitializationStageData> = {},
): OrdersV2InitializationStageData {
  return {
    location: 'Warszawa',
    sapNumber: 'SAP-0001',
    partnerId: 'partner-1',
    specialistAccountId: 'specialist-1',
    ...overrides,
  }
}

export function makeTechnicalStageData(
  overrides: DeepPartial<OrdersV2TechnicalStageData> = {},
): OrdersV2TechnicalStageData {
  const { warehouseRequestedObjects, additionalTechnicalAttachments, ...restOverrides } = overrides

  return {
    activityDescription: '',
    keysLocation: '',
    oldTechnologyPdf: '',
    newTechnologyPdf: '',
    workGuidelines: '',
    copperInstallationScope: '',
    aggregatesLocation: '',
    crewWorkLimitations: '',
    itemsToTake: '',
    warehouseTransportRequired: false,
    itemsToWarehouse: '',
    warehousemanId: '',
    warehousemanName: '',
    warehouseRequestedObjects: (warehouseRequestedObjects ?? []) as OrdersV2WarehouseRequestedObject[],
    additionalTechnicalAttachments: (additionalTechnicalAttachments ?? []) as OrdersV2TechnicalAdditionalAttachment[],
    additionalInformation: '',
    complete: false,
    ...restOverrides,
  }
}

export function makeCoordinatorCrewStageData(
  overrides: DeepPartial<OrdersV2CoordinatorDataCollectionStageData> = {},
): OrdersV2CoordinatorDataCollectionStageData {
  return {
    subcontractorId: '',
    delegated: false,
    estimatedAmount: '',
    collectGasForCro: false,
    foreman: '',
    workers: '',
    foremanWorkerId: '',
    workerIds: [],
    crewStatus: 'Pending',
    complete: false,
    ...overrides,
  }
}

function makeExecutionStageData(
  overrides: DeepPartial<OrdersV2ExecutionStageData> = {},
): OrdersV2ExecutionStageData {
  return {
    demolitionAmount: '',
    workDocumentationPdf: '',
    workDocumentationFileName: '',
    workDocumentationStoredPath: '',
    generatedWorkDocumentationPdf: null,
    workDocumentationApproval: null,
    sealedWorkDocumentationPdf: null,
    executionStartedAt: null,
    executionDoneAt: null,
    ...overrides,
  } as OrdersV2ExecutionStageData
}

function makeInvoiceStageData(
  overrides: DeepPartial<OrdersV2InvoiceStageData> = {},
): OrdersV2InvoiceStageData {
  return {
    invoiceIssued: '',
    workDocumentationPdf: '',
    workDocumentationFileName: '',
    workDocumentationStoredPath: '',
    generatedWorkDocumentationPdf: null,
    workDocumentationApproval: null,
    sealedWorkDocumentationPdf: null,
    ...overrides,
  } as OrdersV2InvoiceStageData
}

function mergeStageData(
  base: OrdersV2StageData,
  overrides?: DeepPartial<OrdersV2StageData>,
): OrdersV2StageData {
  return {
    initialization: makeInitializationStageData({
      ...base.initialization,
      ...(overrides?.initialization ?? {}),
    }),
    dataCollection: {
      specialistTechnical: makeTechnicalStageData({
        ...base.dataCollection.specialistTechnical,
        ...(overrides?.dataCollection?.specialistTechnical ?? {}),
      }),
      coordinatorCrew: makeCoordinatorCrewStageData({
        ...base.dataCollection.coordinatorCrew,
        ...(overrides?.dataCollection?.coordinatorCrew ?? {}),
      }),
      ...(base.dataCollection.coordinatorStage2 || overrides?.dataCollection?.coordinatorStage2
        ? {
            coordinatorStage2: {
              ...(base.dataCollection.coordinatorStage2 ?? {}),
              ...(overrides?.dataCollection?.coordinatorStage2 ?? {}),
            } as NonNullable<OrdersV2StageData['dataCollection']['coordinatorStage2']>,
          }
        : {}),
      ...(overrides?.dataCollection?.warehouseDeliveryObjects !== undefined
        ? {
            warehouseDeliveryObjects: overrides.dataCollection.warehouseDeliveryObjects as OrdersV2StageData['dataCollection']['warehouseDeliveryObjects'],
          }
        : base.dataCollection.warehouseDeliveryObjects !== undefined
          ? {
              warehouseDeliveryObjects: base.dataCollection.warehouseDeliveryObjects,
            }
          : {}),
    },
    execution: makeExecutionStageData({
      ...base.execution,
      ...(overrides?.execution ?? {}),
    }),
    invoice: makeInvoiceStageData({
      ...base.invoice,
      ...(overrides?.invoice ?? {}),
    }),
  }
}

export function makeOrderDetails(overrides: OrdersV2StateOverrides = {}): OrdersV2State {
  const { stageData: stageDataOverrides, ...restOverrides } = overrides
  const baseStageData: OrdersV2StageData = {
    initialization: makeInitializationStageData(),
    dataCollection: {
      specialistTechnical: makeTechnicalStageData(),
      coordinatorCrew: makeCoordinatorCrewStageData({ estimatedAmount: '2100' }),
    },
    execution: makeExecutionStageData({
      workDocumentationPdf: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
      workDocumentationFileName: 'work-documentation.pdf',
      workDocumentationStoredPath: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
    }),
    invoice: makeInvoiceStageData(),
  }

  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    clientCompanyName: 'Client',
    contractorCompanyName: 'Contractor',
    formStage: 'WRealizacji',
    businessStatus: 'DoUzupelnienia',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Pending',
    coordinatorContact: null,
    partnerContact: null,
    foremanWorkflowStatus: null,
    ...restOverrides,
    stageData: mergeStageData(baseStageData, stageDataOverrides),
  }
}

export function makeCoordinatorStage2Details(overrides: OrdersV2StateOverrides = {}): OrdersV2State {
  return makeOrderDetails({
    formStage: 'ZbieranieInformacji',
    businessStatus: 'DoUzupelnienia',
    stageData: {
      dataCollection: {
        coordinatorCrew: {
          ...makeCoordinatorCrewStageData(),
          estimatedAmount: '',
        },
      },
    },
    ...overrides,
  })
}

export function makeSpecialistStage2Details(overrides: OrdersV2StateOverrides = {}): OrdersV2State {
  return makeOrderDetails({
    formStage: 'ZbieranieInformacji',
    businessStatus: 'DoUzupelnienia',
    stageData: {
      dataCollection: {
        specialistTechnical: makeTechnicalStageData(),
        coordinatorCrew: makeCoordinatorCrewStageData(),
      },
    },
    ...overrides,
  })
}

export function makeInvoiceStageDetails(overrides: OrdersV2StateOverrides = {}): OrdersV2State {
  return makeOrderDetails({
    formStage: 'WystawianieFaktury',
    businessStatus: 'WystawianieFaktury',
    stageData: {
      dataCollection: {
        coordinatorCrew: makeCoordinatorCrewStageData({
          estimatedAmount: '2100',
          foremanWorkerId: 'worker-1',
          workerIds: ['worker-1'],
          complete: true,
        }),
      },
      execution: makeExecutionStageData({
        demolitionAmount: '1500',
        workDocumentationPdf: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
        workDocumentationFileName: 'work-documentation.pdf',
        workDocumentationStoredPath: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
        generatedWorkDocumentationPdf: makeGeneratedWorkDocumentationPdf(),
        workDocumentationApproval: {
          state: 'approved',
          approvedAtUtc: '2026-03-15T10:35:00.000Z',
          approvedByUserId: 'coord-1',
          approvedSourceFingerprint: 'fp-1',
          isValid: true,
        },
        executionStartedAt: '2026-03-15T07:00:00.000Z',
        executionDoneAt: '2026-03-15T10:00:00.000Z',
      }),
      invoice: makeInvoiceStageData({
        workDocumentationPdf: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
        workDocumentationFileName: 'work-documentation.pdf',
        workDocumentationStoredPath: 'C:\\RemodulFiles\\order-1\\work-documentation.pdf',
        generatedWorkDocumentationPdf: makeGeneratedWorkDocumentationPdf(),
        workDocumentationApproval: {
          state: 'approved',
          approvedAtUtc: '2026-03-15T10:35:00.000Z',
          approvedByUserId: 'coord-1',
          approvedSourceFingerprint: 'fp-1',
          isValid: true,
        },
      }),
    },
    ...overrides,
  })
}

export function makeHistoryEntry(overrides: Partial<OrdersV2HistoryItem> = {}): OrdersV2HistoryItem {
  return {
    historyEntryId: 'history-1',
    orderId: 'order-1',
    eventType: 'OrderCreated',
    actorRole: 'Koordynator',
    occurredAt: '2026-03-05T10:00:00.000Z',
    payload: null,
    ...overrides,
  }
}

export function makeWorker(overrides: Record<string, unknown> = {}) {
  return {
    workerId: 'worker-1',
    subcontractorId: null,
    firstName: 'Jan',
    lastName: 'Monter',
    phone: '+48 700 111 222',
    email: 'jan.monter@example.com',
    isActive: true,
    ...overrides,
  }
}

export function makeSubcontractor(overrides: Record<string, unknown> = {}) {
  return {
    subcontractorId: 'sub-1',
    firstName: 'Piotr',
    lastName: 'Podwykonawca',
    phone: '+48 600 300 200',
    email: 'piotr.podwykonawca@example.com',
    isActive: true,
    ...overrides,
  }
}

export function setupOrdersV2DetailsPageTest() {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  }

  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
  }

  mockOrdersRole = 'Koordynator'
  latestRealtimeHandler = null

  startRealtimeConnectionMock.mockReset()
  stopRealtimeConnectionMock.mockReset()
  getOrderV2Mock.mockReset()
  listOrderV2HistoryMock.mockReset()
  getOrderV2ForemanWorkflowMock.mockReset()
  decideOrderV2ForemanBeforeMock.mockReset()
  downloadOrderV2ForemanMediaPreviewMock.mockReset()
  listSubcontractorsMock.mockReset()
  listWarehousemenMock.mockReset()
  listWarehouseDeliveryObjectCatalogMock.mockReset()
  listWorkersMock.mockReset()
  updateOrderV2StageMock.mockReset()
  transitionOrderV2Mock.mockReset()
  downloadOrderV2GeneratedWorkDocumentationPdfMock.mockReset()
  approveOrderV2WorkDocumentationMock.mockReset()
  uploadOrderV2TechnicalPdfMock.mockReset()
  downloadOrderV2TechnicalPdfMock.mockReset()
  listOrderWorkersMock.mockReset()
  completeOrderV2CrewMock.mockReset()
  assignOrderV2SubcontractorMock.mockReset()

  startRealtimeConnectionMock.mockResolvedValue(undefined)
  stopRealtimeConnectionMock.mockResolvedValue(undefined)
  getOrderV2Mock.mockResolvedValue(makeOrderDetails())
  listOrderV2HistoryMock.mockResolvedValue([])
  getOrderV2ForemanWorkflowMock.mockResolvedValue(null)
  decideOrderV2ForemanBeforeMock.mockResolvedValue({})
  downloadOrderV2ForemanMediaPreviewMock.mockResolvedValue({
    blob: new Blob(['preview'], { type: 'image/jpeg' }),
    contentType: 'image/jpeg',
  })
  listSubcontractorsMock.mockResolvedValue([])
  listWarehousemenMock.mockResolvedValue([])
  listWarehouseDeliveryObjectCatalogMock.mockResolvedValue([])
  listWorkersMock.mockResolvedValue([makeWorker(), makeWorker({ workerId: 'worker-2', firstName: 'Ola', email: 'ola.monter@example.com', phone: '+48 700 111 223' })])
  updateOrderV2StageMock.mockResolvedValue(makeOrderDetails())
  transitionOrderV2Mock.mockResolvedValue(makeOrderDetails({ businessStatus: 'Odwolane' }))
  downloadOrderV2GeneratedWorkDocumentationPdfMock.mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'work-documentation-generated.pdf',
  })
  approveOrderV2WorkDocumentationMock.mockResolvedValue({})
  uploadOrderV2TechnicalPdfMock.mockResolvedValue(makeSpecialistStage2Details())
  downloadOrderV2TechnicalPdfMock.mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'technical.pdf',
  })
  listOrderWorkersMock.mockResolvedValue([])
  completeOrderV2CrewMock.mockResolvedValue({})
  assignOrderV2SubcontractorMock.mockResolvedValue({})

  if (!globalThis.URL.createObjectURL) {
    Object.defineProperty(globalThis.URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock') })
  }
  if (!globalThis.URL.revokeObjectURL) {
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { value: vi.fn() })
  }
}

export function renderOrdersV2DetailsPage(options?: {
  orderId?: string
  initialEntries?: string[]
  details?: OrdersV2State
  detailsSequence?: OrdersV2State[]
  history?: OrdersV2HistoryItem[]
  foremanWorkflow?: OrdersV2ForemanWorkflow | null
}): RenderResult {
  const orderId = options?.orderId ?? options?.details?.orderId ?? options?.detailsSequence?.[0]?.orderId ?? 'order-1'

  if (options?.detailsSequence?.length) {
    getOrderV2Mock.mockReset()
    const [first, ...rest] = options.detailsSequence
    getOrderV2Mock.mockResolvedValueOnce(first)
    for (const item of rest) {
      getOrderV2Mock.mockResolvedValueOnce(item)
    }
    getOrderV2Mock.mockResolvedValue(rest.at(-1) ?? first)
  } else if (options?.details) {
    getOrderV2Mock.mockResolvedValue(options.details)
  }

  if (options?.history) {
    listOrderV2HistoryMock.mockResolvedValue(options.history)
  }

  if (options?.foremanWorkflow !== undefined) {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(options.foremanWorkflow)
  }

  return render(
    <MemoryRouter initialEntries={options?.initialEntries ?? [`/orders-v2/orders/${orderId}`]}>
      <Routes>
        <Route path="/orders-v2/orders/:orderId" element={<OrdersV2DetailsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}
