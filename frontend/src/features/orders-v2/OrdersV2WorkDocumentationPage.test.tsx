import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
import { formatLocalDateTimeToMinute } from '../../shared/services/timeService'
import { OrdersV2WorkDocumentationPage } from './OrdersV2WorkDocumentationPage'

const getOrderV2Mock = vi.fn()
const listOrderV2HistoryMock = vi.fn()
const getOrderV2ForemanWorkflowMock = vi.fn()
const approveOrderV2WorkDocumentationMock = vi.fn()
const confirmOrderV2CoordinatorCroGasMock = vi.fn()
const generateOrderV2GeneratedWorkDocumentationPdfMock = vi.fn()
const downloadOrderV2GeneratedWorkDocumentationPdfMock = vi.fn()
const downloadOrderV2SealedWorkDocumentationPdfMock = vi.fn()
const decideOrderV2ForemanBeforeDecisionMock = vi.fn()
const decideOrderV2ForemanAfterDecisionMock = vi.fn()
const downloadOrderV2ForemanMediaPreviewMock = vi.fn()
const downloadOrderV2ProtectedPreviewMock = vi.fn()
const saveBlobAsFileMock = vi.fn()
const createObjectUrlMock = vi.fn()
const revokeObjectUrlMock = vi.fn()
const startRealtimeConnectionMock = vi.fn()
const stopRealtimeConnectionMock = vi.fn()
const scrollToMock = vi.fn()

vi.mock('../../shared/api/fileDownload', () => ({
  saveBlobAsFile: (...args: unknown[]) => saveBlobAsFileMock(...args),
}))

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => {
      if (key === 'ordersV2.workDocumentation.beforeAttempts.submittedAt') return 'submitted {value}'
      if (key === 'ordersV2.workDocumentation.beforeAttempts.decidedAt') return 'decided {value}'
      if (key === 'ordersV2.workDocumentation.beforeAttempts.decidedBy') return 'decided by {value}'
      return key
    },
    language: 'pl',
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

vi.mock('../auth/authErrors', () => ({
  isApiError: () => false,
}))

vi.mock('./ordersV2Api', () => ({
  getOrderV2: (...args: unknown[]) => getOrderV2Mock(...args),
  listOrderV2History: (...args: unknown[]) => listOrderV2HistoryMock(...args),
  getOrderV2ForemanWorkflow: (...args: unknown[]) => getOrderV2ForemanWorkflowMock(...args),
  approveOrderV2WorkDocumentation: (...args: unknown[]) => approveOrderV2WorkDocumentationMock(...args),
  confirmOrderV2CoordinatorCroGas: (...args: unknown[]) => confirmOrderV2CoordinatorCroGasMock(...args),
  generateOrderV2GeneratedWorkDocumentationPdf: (...args: unknown[]) => generateOrderV2GeneratedWorkDocumentationPdfMock(...args),
  downloadOrderV2GeneratedWorkDocumentationPdf: (...args: unknown[]) => downloadOrderV2GeneratedWorkDocumentationPdfMock(...args),
  downloadOrderV2SealedWorkDocumentationPdf: (...args: unknown[]) => downloadOrderV2SealedWorkDocumentationPdfMock(...args),
  decideOrderV2ForemanBeforeDecision: (...args: unknown[]) => decideOrderV2ForemanBeforeDecisionMock(...args),
  decideOrderV2ForemanAfterDecision: (...args: unknown[]) => decideOrderV2ForemanAfterDecisionMock(...args),
  downloadOrderV2ForemanMediaPreview: (...args: unknown[]) => downloadOrderV2ForemanMediaPreviewMock(...args),
  downloadOrderV2ProtectedPreview: (...args: unknown[]) => downloadOrderV2ProtectedPreviewMock(...args),
}))

vi.mock('./realtime/ordersV2Realtime', () => ({
  createOrdersV2RealtimeConnection: () => ({
    start: (...args: unknown[]) => startRealtimeConnectionMock(...args),
    stop: (...args: unknown[]) => stopRealtimeConnectionMock(...args),
  }),
}))

function createBaseOrder(overrides: Record<string, unknown> = {}) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-20',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
    formStage: 'WRealizacji',
    businessStatus: 'WRealizacji',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: true,
    stageData: {
      execution: {
        generatedWorkDocumentationPdf: null,
        workDocumentationApproval: null,
      },
    },
    ...overrides,
  }
}

function createPendingWorkflow({
  availableActions = ['confirm_before'],
}: {
  availableActions?: string[]
} = {}) {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
    nextAction: 'ContinueDuring',
    foremanCompletionState: 'in_progress',
    beforePartnerConfirmation: { status: 'pending', sentAt: null, confirmedAt: null },
    beforeApproval: { state: 'pending', submittedAt: null, approvedByRole: null, approvedAt: null },
    workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions },
    mediaSummary: { total: 4, before: 1, during: 2, after: 1, issueTowar: 0, issueScope: 0, latest: [] },
    beforePhotos: [
      {
        mediaId: 'before-1',
        context: 'before',
        clientMediaId: 'before-client-1',
        tagKind: 'preset',
        tagValue: 'Drzwi',
        additionalTags: [{ kind: 'room', value: 'Parter' }],
        storedPath: null,
        previewUrl: '/before-1.jpg',
        contentType: 'image/jpeg',
        size: 128,
        completedAt: '2026-03-20T08:00:00.000Z',
      },
    ],
    duringObjects: [
      {
        objectId: 'object-1',
        name: 'Szafa',
        createdAt: '2026-03-20T09:00:00.000Z',
        isClientWarehouse: true,
        tag: 'Magazyn klienta',
        statusLabel: 'Do wysyłki (magazyn klienta)',
        shots: {
          front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
          right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
          back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
        },
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 1,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          { slotKey: 'front', mediaId: 'receipt-front-1', previewUrl: '/api/orders-v2/orders/order-1/warehouseman-objects/object-1/receipt-slots/front/preview', status: 'complete', completedAt: '2026-03-20T09:11:00.000Z' },
          { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
        ],
        extraPhotos: [
          { mediaId: 'extra-1', clientMediaId: 'extra-1', previewUrl: '/extra-1.jpg', storedPath: null, completedAt: '2026-03-20T09:10:00.000Z', contentType: 'image/jpeg' },
        ],
      },
    ],
    croGas: {
      required: true,
      status: 'deferred_to_coordinator',
      quantityKg: null,
      isBlockingDuringCompletion: false,
      blockingReason: null,
      photos: {
        nameplate: {
          mediaId: 'cro-nameplate',
          clientMediaId: 'cro-nameplate-client',
          previewUrl: '/cro-nameplate.jpg',
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-03-20T09:12:00.000Z',
        },
        scaleWithCylinder: null,
      },
    },
    afterPhotos: [
      {
        mediaId: 'after-1',
        context: 'after',
        clientMediaId: 'after-client-1',
        tagKind: 'preset',
        tagValue: 'Final',
        additionalTags: [],
        storedPath: null,
        previewUrl: '/after-1.jpg',
        contentType: 'image/jpeg',
        size: 128,
        completedAt: '2026-03-20T10:00:00.000Z',
      },
    ],
  }
}

function createCompleteWorkflow() {
  return {
    ...createPendingWorkflow({ availableActions: [] }),
    foremanWorkflowStatus: 'ZAKONCZONA',
    stepStatuses: { before: 'done', during: 'done', after: 'done' },
    nextAction: 'Finalize',
    foremanCompletionState: 'complete',
    beforeApproval: {
      state: 'approved',
      submittedAt: '2026-03-20T08:05:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-03-20T08:10:00.000Z',
    },
    duringObjects: [
      {
        objectId: 'object-complete-1',
        name: 'Szafa',
        createdAt: '2026-03-20T09:00:00.000Z',
        isClientWarehouse: false,
        tag: null,
        statusLabel: 'Komplet zdjęć',
        shots: {
          front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
        },
        extraPhotos: [],
      },
    ],
    croGas: {
      required: false,
      status: 'not_required',
      quantityKg: null,
      isBlockingDuringCompletion: false,
      blockingReason: null,
      photos: {
        nameplate: null,
        scaleWithCylinder: null,
      },
    },
  }
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/orders-v2/orders/order-1/work-documentation']}>
      <Routes>
        <Route path="/orders-v2/orders/:orderId/work-documentation" element={<OrdersV2WorkDocumentationPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function renderPageWithRouter(initialEntry = '/orders-v2/orders/order-1/work-documentation') {
  const router = createMemoryRouter(
    [
      {
        path: '/orders-v2/orders/:orderId/work-documentation',
        element: <OrdersV2WorkDocumentationPage />,
      },
    ],
    { initialEntries: [initialEntry] },
  )

  const view = render(<RouterProvider router={router} />)
  return { ...view, router }
}

function setWindowScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    value,
  })
}

describe('OrdersV2WorkDocumentationPage', () => {
  beforeEach(() => {
    let objectUrlCounter = 0

    getOrderV2Mock.mockReset()
    listOrderV2HistoryMock.mockReset()
    getOrderV2ForemanWorkflowMock.mockReset()
    approveOrderV2WorkDocumentationMock.mockReset()
    confirmOrderV2CoordinatorCroGasMock.mockReset()
    generateOrderV2GeneratedWorkDocumentationPdfMock.mockReset()
    downloadOrderV2GeneratedWorkDocumentationPdfMock.mockReset()
    downloadOrderV2SealedWorkDocumentationPdfMock.mockReset()
    decideOrderV2ForemanBeforeDecisionMock.mockReset()
    decideOrderV2ForemanAfterDecisionMock.mockReset()
    downloadOrderV2ForemanMediaPreviewMock.mockReset()
    downloadOrderV2ProtectedPreviewMock.mockReset()
    saveBlobAsFileMock.mockReset()
    createObjectUrlMock.mockReset()
    revokeObjectUrlMock.mockReset()
    startRealtimeConnectionMock.mockReset()
    stopRealtimeConnectionMock.mockReset()
    scrollToMock.mockReset()
    startRealtimeConnectionMock.mockResolvedValue(undefined)
    stopRealtimeConnectionMock.mockResolvedValue(undefined)
    setWindowScrollY(0)
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      value: scrollToMock,
    })

    createObjectUrlMock.mockImplementation(() => {
      objectUrlCounter += 1
      return `blob:preview-${objectUrlCounter}`
    })
    revokeObjectUrlMock.mockImplementation(() => undefined)
    Object.defineProperty(globalThis.URL, 'createObjectURL', {
      value: createObjectUrlMock,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', {
      value: revokeObjectUrlMock,
      writable: true,
      configurable: true,
    })

    approveOrderV2WorkDocumentationMock.mockResolvedValue({
      state: 'approved',
      approvedAtUtc: '2026-03-20T10:10:00.000Z',
      approvedByUserId: 'acc-1',
      approvedSourceFingerprint: 'fp-1',
      isValid: true,
    })
    confirmOrderV2CoordinatorCroGasMock.mockResolvedValue(undefined)
    generateOrderV2GeneratedWorkDocumentationPdfMock.mockResolvedValue({
      fileName: 'dokumentacja-prac-ZL-1-roboczy.pdf',
      generatedAtUtc: '2026-03-20T10:00:00.000Z',
      generatedByUserId: 'acc-1',
      sourceFingerprint: 'fp-1',
      isDraft: true,
      isStale: false,
      status: 'draft',
    })
    downloadOrderV2GeneratedWorkDocumentationPdfMock.mockResolvedValue({
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      fileName: 'dokumentacja-prac-ZL-1-roboczy.pdf',
    })
    downloadOrderV2SealedWorkDocumentationPdfMock.mockResolvedValue({
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      fileName: 'dokumentacja-prac-ZL-1-finalny.pdf',
    })
    decideOrderV2ForemanBeforeDecisionMock.mockResolvedValue(undefined)
    decideOrderV2ForemanAfterDecisionMock.mockResolvedValue(undefined)
    downloadOrderV2ForemanMediaPreviewMock.mockImplementation(
      async (_orderId: string, mediaId: string) => ({
        blob: new Blob([mediaId], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      }),
    )
    downloadOrderV2ProtectedPreviewMock.mockImplementation(
      async (previewPath: string) => ({
        blob: new Blob([previewPath], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      }),
    )

    getOrderV2Mock.mockResolvedValue(createBaseOrder())
    listOrderV2HistoryMock.mockResolvedValue([])
  })

  test('renders waiting placeholders when workDocumentation data is incomplete', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(null)

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-page-title')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-back-link')).toHaveTextContent('ordersV2.workDocumentation.backToOrder')
    expect(screen.getByTestId('orders-v2-work-documentation-back-link')).toHaveAttribute('href', '/orders-v2/orders/order-1')
    expect(screen.getByTestId('orders-v2-work-documentation-banner')).toHaveTextContent('ordersV2.workDocumentation.banner.waiting')
    expect(screen.getByTestId('orders-v2-work-documentation-client-company')).toHaveTextContent('Klient Tenant')
    expect(screen.getByTestId('orders-v2-work-documentation-contractor-company')).toHaveTextContent('Wykonawca Tenant')
    expect(screen.getByTestId('orders-v2-work-documentation-before-section-empty')).toHaveTextContent('ordersV2.workDocumentation.empty.before')
    expect(screen.getByTestId('orders-v2-work-documentation-during-section-empty')).toHaveTextContent('ordersV2.workDocumentation.empty.during')
    expect(screen.getByTestId('orders-v2-work-documentation-after-section-empty')).toHaveTextContent('ordersV2.workDocumentation.empty.after')
    expect(screen.getByTestId('orders-v2-work-documentation-coordinator-approval')).toHaveTextContent('ordersV2.workDocumentation.coordinatorApproval.not_approved')
    expect(screen.getByTestId('orders-v2-work-documentation-approve')).toBeDisabled()
  })

  test('renders foreman additional notes below during objects as escaped text', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      additionalNotes: [
        {
          noteId: 'note-1',
          body: '<img onerror=alert(1)>\nDrugi wiersz',
          createdAt: '2026-03-20T09:30:00.000Z',
          addedByRole: 'Pracownik',
          mutationId: 'foreman-note-1',
        },
      ],
    })

    renderPage()

    const box = await screen.findByTestId('orders-v2-work-documentation-foreman-notes')
    expect(box).toHaveTextContent('ordersV2.workDocumentation.additionalNotes.title')
    expect(box).toHaveTextContent('<img onerror=alert(1)>')
    expect(box).toHaveTextContent('Drugi wiersz')
    expect(within(box).queryByRole('img')).not.toBeInTheDocument()
  })

  test('shows back-to-top action after scrolling down and returns to the top', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-page-title')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-work-documentation-back-to-top')).not.toBeInTheDocument()

    act(() => {
      setWindowScrollY(481)
      window.dispatchEvent(new Event('scroll'))
    })

    const button = await screen.findByTestId('orders-v2-work-documentation-back-to-top')
    expect(button).toHaveTextContent('ordersV2.workDocumentation.actions.backToTop')

    fireEvent.click(button)

    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })

    act(() => {
      setWindowScrollY(0)
      window.dispatchEvent(new Event('scroll'))
    })

    await waitFor(() => expect(screen.queryByTestId('orders-v2-work-documentation-back-to-top')).not.toBeInTheDocument())
  })

  test('renders compact decision panel with generate action when PDF is missing', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())

    renderPage()

    const panel = await screen.findByTestId('orders-v2-work-documentation-decision-panel')
    expect(panel).toHaveClass('xl:hidden')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-pdf-status')).toHaveTextContent('ordersV2.workDocumentation.generatedPdf.missing')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-cro-status')).toHaveTextContent('ordersV2.workDocumentation.cro.status.deferred_to_coordinator')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-approval-status')).toHaveTextContent('ordersV2.workDocumentation.coordinatorApproval.not_approved')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-primary-action')).toHaveTextContent('ordersV2.workDocumentation.actions.generatePdf')
  })

  test('compact decision panel exposes download when the current PDF exists but approval is still blocked', async () => {
    getOrderV2Mock.mockResolvedValue(createBaseOrder({
      stageData: {
        execution: {
          generatedWorkDocumentationPdf: {
            fileName: 'dokumentacja-prac-ZL-1.pdf',
            generatedAtUtc: '2026-03-20T10:00:00.000Z',
            generatedByUserId: 'acc-1',
            sourceFingerprint: 'fp-1',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
          workDocumentationApproval: null,
        },
      },
    }))
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())

    renderPage()

    const panel = await screen.findByTestId('orders-v2-work-documentation-decision-panel')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-pdf-status')).toHaveTextContent('ordersV2.workDocumentation.generatedPdf.current')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-primary-action')).toHaveTextContent('ordersV2.workDocumentation.actions.downloadCurrentPdf')
  })

  test('compact decision panel promotes approve when the workDocumentation is ready', async () => {
    getOrderV2Mock.mockResolvedValue(createBaseOrder({
      stageData: {
        execution: {
          generatedWorkDocumentationPdf: {
            fileName: 'dokumentacja-prac-ZL-1.pdf',
            generatedAtUtc: '2026-03-20T10:00:00.000Z',
            generatedByUserId: 'acc-1',
            sourceFingerprint: 'fp-1',
            isDraft: false,
            isStale: false,
            status: 'current',
          },
          workDocumentationApproval: null,
        },
      },
    }))
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createCompleteWorkflow())

    renderPage()

    const action = within(await screen.findByTestId('orders-v2-work-documentation-decision-panel'))
      .getByTestId('orders-v2-work-documentation-decision-primary-action')
    expect(action).toHaveTextContent('ordersV2.workDocumentation.actions.approve')
    expect(action).not.toBeDisabled()
  })

  test('compact decision panel asks for regeneration when PDF is stale', async () => {
    getOrderV2Mock.mockResolvedValue(createBaseOrder({
      stageData: {
        execution: {
          generatedWorkDocumentationPdf: {
            fileName: 'dokumentacja-prac-ZL-1.pdf',
            generatedAtUtc: '2026-03-20T10:00:00.000Z',
            generatedByUserId: 'acc-1',
            sourceFingerprint: 'fp-old',
            isDraft: false,
            isStale: true,
            status: 'stale',
          },
          workDocumentationApproval: null,
        },
      },
    }))
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createCompleteWorkflow())

    renderPage()

    const panel = await screen.findByTestId('orders-v2-work-documentation-decision-panel')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-pdf-status')).toHaveTextContent('ordersV2.workDocumentation.generatedPdf.stale')
    expect(within(panel).getByTestId('orders-v2-work-documentation-decision-primary-action')).toHaveTextContent('ordersV2.workDocumentation.actions.generatePdf')
  })

  test('loads previews via authenticated download, renders company metadata, and exposes before approval CTA', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())

    renderPage()

    await waitFor(() => expect(downloadOrderV2ForemanMediaPreviewMock).toHaveBeenCalledTimes(5))
    expect(downloadOrderV2ProtectedPreviewMock).toHaveBeenCalledTimes(1)
    expect(downloadOrderV2ForemanMediaPreviewMock).toHaveBeenCalledWith('order-1', 'before-1', 'image/jpeg')
    expect(downloadOrderV2ProtectedPreviewMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-1/warehouseman-objects/object-1/receipt-slots/front/preview',
      null,
    )
    expect(screen.getByTestId('orders-v2-work-documentation-client-company')).toHaveTextContent('Klient Tenant')
    expect(screen.getByTestId('orders-v2-work-documentation-contractor-company')).toHaveTextContent('Wykonawca Tenant')
    expect(screen.getByTestId('orders-v2-work-documentation-confirm-before')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.pending')
    expect(screen.getByTestId('orders-v2-work-documentation-banner')).toHaveTextContent('ordersV2.workDocumentation.banner.beforePending')
    expect(screen.getByTestId('orders-v2-work-documentation-during-object')).toHaveTextContent('Szafa')
    expect(screen.getByTestId('orders-v2-work-documentation-during-object')).toHaveTextContent('Magazyn klienta')
    expect(screen.getByTestId('orders-v2-work-documentation-during-object')).toHaveTextContent('ordersV2.workDocumentation.objectSections.warehouseReceipt')
    expect(screen.getByTestId('orders-v2-work-documentation-during-object')).toHaveTextContent('1/5 ordersV2.workDocumentation.progress.photos')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-section')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorState.pending')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-hint')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorHint.pending')
    expect(screen.getAllByAltText('Drzwi')[0]).toHaveAttribute('src', 'blob:preview-1')
    expect(screen.getAllByText('Parter')[0]).toBeInTheDocument()
    expect(screen.getAllByAltText('Drzwi')[0]).not.toHaveAttribute('src', '/before-1.jpg')
  })

  test('hides before decision controls when pending before approval has no confirm_before capability', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow({ availableActions: [] }))

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-page-title')).toBeInTheDocument())

    expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.pending')
    expect(screen.queryByTestId('orders-v2-work-documentation-confirm-before')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-confirm-before-banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-confirm-before-section')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-reject-before-note')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-reject-before')).not.toBeInTheDocument()
  })

  test('refreshes workDocumentation data live when workflow changes through realtime', async () => {
    let emitOrderChanged: ((event: { orderId: string; changeKind: string }) => void) | null = null
    startRealtimeConnectionMock.mockImplementation(async (_orderId: string, onOrderChanged: (event: { orderId: string; changeKind: string }) => void) => {
      emitOrderChanged = onOrderChanged
    })

    const initialWorkflow = createPendingWorkflow()
    const refreshedWorkflow = {
      ...createPendingWorkflow(),
      duringObjects: [
        {
          objectId: 'object-live-2',
          name: 'Agregat live',
          createdAt: '2026-03-20T09:20:00.000Z',
          isClientWarehouse: false,
          tag: null,
          statusLabel: 'Komplet zdjęć',
          shots: {
            front: { status: 'done', mediaId: 'live-front', clientMediaId: 'live-front', previewUrl: '/live-front.jpg', storedPath: null, completedAt: '2026-03-20T09:21:00.000Z', contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'live-left', clientMediaId: 'live-left', previewUrl: '/live-left.jpg', storedPath: null, completedAt: '2026-03-20T09:22:00.000Z', contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'live-right', clientMediaId: 'live-right', previewUrl: '/live-right.jpg', storedPath: null, completedAt: '2026-03-20T09:23:00.000Z', contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'live-back', clientMediaId: 'live-back', previewUrl: '/live-back.jpg', storedPath: null, completedAt: '2026-03-20T09:24:00.000Z', contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
      croGas: {
        required: true,
        status: 'measured' as const,
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-live-nameplate',
            clientMediaId: 'cro-live-nameplate-client',
            previewUrl: '/cro-live-nameplate.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:25:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-live-scale',
            clientMediaId: 'cro-live-scale-client',
            previewUrl: '/cro-live-scale.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:26:00.000Z',
          },
        },
      },
    }

    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(initialWorkflow)
      .mockResolvedValueOnce(refreshedWorkflow)

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-page-title')).toBeInTheDocument())
    expect(screen.queryByText('Agregat live')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorState.pending')

    await act(async () => {
      if (!emitOrderChanged) {
        throw new Error('realtime order change handler was not captured')
      }

      emitOrderChanged({ orderId: 'order-1', changeKind: 'workflow' })
    })

    await waitFor(() => expect(screen.getByText('Agregat live')).toBeInTheDocument())
    expect(screen.queryByText('Magazyn klienta')).not.toBeInTheDocument()
    expect(screen.queryByText('ordersV2.workDocumentation.objectSections.warehouseReceipt')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorState.done')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-hint')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorHint.done')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-quantity')).toHaveTextContent('12.5 kg')
    expect(getOrderV2ForemanWorkflowMock).toHaveBeenCalledTimes(2)
  })

  test('marks CRO as completed in the progress stepper when foreman already measured gas', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      croGas: {
        required: true,
        status: 'measured',
        quantityKg: '1.1',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-nameplate-measured',
            clientMediaId: 'cro-nameplate-measured-client',
            previewUrl: '/cro-nameplate-measured.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:12:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-scale-measured',
            clientMediaId: 'cro-scale-measured-client',
            previewUrl: '/cro-scale-measured.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:13:00.000Z',
          },
        },
      },
    })

    renderPage()

    const croStep = await screen.findByRole('button', { name: /CRO/i })
    await waitFor(() => expect(croStep).toHaveClass('border-emerald-500'))
    expect(croStep).toHaveTextContent('1.1 kg')

    const croSection = screen.getByTestId('orders-v2-work-documentation-cro-section')
    const croStatusBadge = croSection.querySelector('span.rounded-full.border')
    expect(croStatusBadge).not.toBeNull()
    expect(croStatusBadge?.className).toContain('bg-emerald-100')
  })

  test('renders during object with waiting completeness when foreman has not uploaded any required shots yet', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      mediaSummary: { total: 1, before: 1, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
      duringObjects: [
        {
          objectId: 'object-empty',
          name: 'Szafa bez ujec',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
          },
          extraPhotos: [],
        },
      ],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
      afterPhotos: [],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-during-object')).toBeInTheDocument())
    const card = screen.getByTestId('orders-v2-work-documentation-during-object')
    expect(card).toHaveTextContent('Szafa bez ujec')
    expect(card).toHaveTextContent('0/4 ordersV2.workDocumentation.progress.photos')
    expect(card).toHaveTextContent('Brak ujec')
    expect(card).not.toHaveTextContent('ordersV2.workDocumentation.objectSections.warehouseReceipt')
  })

  test('renders a separate before draft block when only a before draft exists', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforePhotos: [],
      beforeAttempts: [],
      beforeDraft: {
        attemptNumber: 1,
        status: 'initial_draft',
        baseAttemptNumber: null,
        photos: [
          {
            mediaId: 'draft-photo',
            context: 'before',
            clientMediaId: 'draft-photo',
            tagKind: 'preset',
            tagValue: 'Wejscie robocze',
            additionalTags: [{ kind: 'custom', value: 'na_zywo' }],
            storedPath: null,
            previewUrl: '/draft-photo.jpg',
            contentType: 'image/jpeg',
            size: 121,
            completedAt: '2026-03-20T08:20:00.000Z',
          },
        ],
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-section-empty')).toHaveTextContent('ordersV2.workDocumentation.empty.before')
    expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toHaveTextContent('ordersV2.workDocumentation.beforeDraft.status.initial_draft')
    expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toHaveTextContent('Wejscie robocze')
    await waitFor(() => expect(downloadOrderV2ForemanMediaPreviewMock).toHaveBeenCalledWith('order-1', 'draft-photo', 'image/jpeg'))
    expect(screen.queryByTestId('orders-v2-work-documentation-before-attempts')).not.toBeInTheDocument()
  })

  test('renders current before state, a separate before draft block, and immutable attempt history', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'rejected', submittedAt: null, approvedByRole: null, approvedAt: null },
      beforePartnerConfirmation: {
        status: 'rejected',
        sentAt: '2026-03-20T08:00:00.000Z',
        confirmedAt: '2026-03-20T08:10:00.000Z',
        decisionNote: 'Popraw wejscie',
      },
      beforeAttempts: [
        {
          attemptNumber: 1,
          status: 'rejected',
          submittedAt: '2026-03-20T08:00:00.000Z',
          decidedAt: '2026-03-20T08:10:00.000Z',
          decidedByRole: 'Partner',
          decisionNote: 'Popraw wejscie',
          photos: [
            {
              mediaId: 'attempt-1-photo',
              context: 'before',
              clientMediaId: 'attempt-1-photo',
              tagKind: 'preset',
              tagValue: 'Wejscie stare',
              additionalTags: [],
              storedPath: null,
              previewUrl: '/attempt-1-photo.jpg',
              contentType: 'image/jpeg',
              size: 120,
              completedAt: '2026-03-20T08:00:00.000Z',
            },
          ],
        },
      ],
      beforeDraft: {
        attemptNumber: 2,
        status: 'rejected_resubmission',
        baseAttemptNumber: 1,
        photos: [
          {
            mediaId: 'draft-photo',
            context: 'before',
            clientMediaId: 'draft-photo',
            tagKind: 'preset',
            tagValue: 'Wejscie nowe',
            additionalTags: [{ kind: 'custom', value: 'na_zywo' }],
            storedPath: null,
            previewUrl: '/draft-photo.jpg',
            contentType: 'image/jpeg',
            size: 121,
            completedAt: '2026-03-20T08:20:00.000Z',
          },
        ],
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-current')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-current')).toHaveTextContent('Drzwi')
    expect(screen.getByTestId('orders-v2-work-documentation-before-current')).not.toHaveTextContent('Wejscie nowe')
    expect(screen.getByTestId('orders-v2-work-documentation-before-current')).not.toHaveTextContent('Wejscie stare')
    expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toHaveTextContent('Wejscie nowe')
    expect(screen.getByTestId('orders-v2-work-documentation-before-draft')).toHaveTextContent('na_zywo')
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempts')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-1')).toHaveTextContent(
      'ordersV2.workDocumentation.beforeAttempts.status.rejected',
    )
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-1')).toHaveTextContent('Wejscie stare')
    expect(screen.getByTestId('orders-v2-work-documentation-before-section')).toBeInTheDocument()
  })

  test('renders after attempt photos with after-specific test ids', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      afterPhotos: [],
      afterPartnerConfirmation: {
        status: 'rejected',
        sentAt: '2026-03-20T10:00:00.000Z',
        confirmedAt: '2026-03-20T10:05:00.000Z',
        decisionNote: 'Popraw zdjecie po demontazu',
      },
      afterAttempts: [
        {
          attemptNumber: 1,
          status: 'rejected',
          submittedAt: '2026-03-20T10:00:00.000Z',
          decidedAt: '2026-03-20T10:05:00.000Z',
          decidedByRole: 'Koordynator',
          decisionNote: 'Popraw zdjecie po demontazu',
          photos: [
            {
              mediaId: 'after-attempt-photo',
              context: 'after',
              clientMediaId: 'after-attempt-photo',
              tagKind: 'preset',
              tagValue: 'Lokal po demontazu',
              additionalTags: [],
              storedPath: null,
              previewUrl: '/after-attempt-photo.jpg',
              contentType: 'image/jpeg',
              size: 120,
              completedAt: '2026-03-20T10:00:00.000Z',
            },
          ],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-after-attempts')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-after-attempt-photo-1')).toHaveTextContent('Lokal po demontazu')
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-after-attempt-photo-image-1')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-work-documentation-before-attempt-photo-1')).not.toBeInTheDocument()
  })

  test('renders before-attempt primary tag as label and remaining tags as chips', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeAttempts: [
        {
          attemptNumber: 2,
          status: 'pending',
          submittedAt: '2026-03-20T08:20:00.000Z',
          decidedAt: null,
          decidedByRole: null,
          decisionNote: null,
          photos: [
            {
              mediaId: 'attempt-2-photo',
              context: 'before',
              clientMediaId: 'attempt-2-photo',
              tagKind: 'preset',
              tagValue: 'Sala',
              additionalTags: [
                { kind: 'custom', value: 'zaplecze' },
                { kind: 'custom', value: 'tabliczka' },
              ],
              storedPath: null,
              previewUrl: '/attempt-2-photo.jpg',
              contentType: 'image/jpeg',
              size: 120,
              completedAt: '2026-03-20T08:20:00.000Z',
            },
          ],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-2')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-2')).toHaveTextContent('Sala')
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-2')).toHaveTextContent('zaplecze')
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-2')).toHaveTextContent('tabliczka')
    expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-2')).toHaveTextContent(
      formatLocalDateTimeToMinute('2026-03-20T08:20:00.000Z', 'pl') ?? '2026-03-20T08:20:00.000Z',
    )
  })

  test('formats before attempt submitted and decision dates to minute precision', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeAttempts: [
        {
          attemptNumber: 1,
          status: 'rejected',
          submittedAt: '2026-03-23T23:03:59.5322850+00:00',
          decidedAt: '2026-03-23T23:04:23.5388850+00:00',
          decidedByRole: 'Partner',
          decisionNote: 'asd',
          photos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-attempt-1')).toBeInTheDocument())
    const attempt = screen.getByTestId('orders-v2-work-documentation-before-attempt-1')
    expect(attempt).toHaveTextContent(
      formatLocalDateTimeToMinute('2026-03-23T23:03:59.5322850+00:00', 'pl') ?? '2026-03-23T23:03:59.5322850+00:00',
    )
    expect(attempt).toHaveTextContent(
      formatLocalDateTimeToMinute('2026-03-23T23:04:23.5388850+00:00', 'pl') ?? '2026-03-23T23:04:23.5388850+00:00',
    )
    expect(attempt).not.toHaveTextContent('2026-03-23T23:03:59.5322850+00:00')
    expect(attempt).not.toHaveTextContent('2026-03-23T23:04:23.5388850+00:00')
  })

  test('shows waiting-for-foreman CRO guidance when no handoff to coordinator was saved yet', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      croGas: {
        required: true,
        status: 'pending_measurement',
        quantityKg: null,
        isBlockingDuringCompletion: true,
        blockingReason: 'Gaz do CRO wymaga uzupelnienia.',
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-section')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorState.awaitingForeman')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-coordinator-hint')).toHaveTextContent('ordersV2.workDocumentation.cro.coordinatorHint.awaitingForeman')
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-confirm-submit')).not.toBeInTheDocument()
  })

  test('does not render legacy hidden pdf export root', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      croGas: {
        required: true,
        status: 'confirmed_by_coordinator',
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-nameplate-final',
            clientMediaId: null,
            previewUrl: '/cro-nameplate-final.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:30:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-scale-final',
            clientMediaId: null,
            previewUrl: '/cro-scale-final.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:31:00.000Z',
          },
        },
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-section')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-work-documentation-pdf-root')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-confirm-submit')).not.toBeInTheDocument()
  })

  test('allows coordinator to reopen confirmed CRO in edit mode and reuse existing photos', async () => {
    const confirmedWorkflow = {
      ...createPendingWorkflow(),
      croGas: {
        required: true,
        status: 'confirmed_by_coordinator' as const,
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-nameplate-confirmed',
            clientMediaId: null,
            previewUrl: '/cro-nameplate-confirmed.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:30:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-scale-confirmed',
            clientMediaId: null,
            previewUrl: '/cro-scale-confirmed.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:31:00.000Z',
          },
        },
      },
    }
    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(confirmedWorkflow)
      .mockResolvedValueOnce({
        ...confirmedWorkflow,
        croGas: {
          ...confirmedWorkflow.croGas,
          quantityKg: '13.0',
        },
      })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-quantity')).toHaveTextContent('12.5 kg'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-edit')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-cro-edit'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toBeInTheDocument())
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toHaveValue('12.5'))
    expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeEnabled()
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input'), { target: { value: '13.0' } })
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit'))

    await waitFor(() =>
      expect(confirmOrderV2CoordinatorCroGasMock).toHaveBeenCalledWith('order-1',
        expect.objectContaining({
          quantityKg: '13.0',
          nameplateFile: null,
          scaleWithCylinderFile: null,
        }),
      ),
    )
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-quantity')).toHaveTextContent('13.0 kg'))
  })

  test('allows coordinator to confirm deferred CRO quantity from workDocumentation and refreshes workflow state', async () => {
    const pendingWorkflow = createPendingWorkflow()
    const nameplateFile = new File(['nameplate'], 'tabliczka.jpg', { type: 'image/jpeg' })
    const scaleFile = new File(['scale'], 'waga.jpg', { type: 'image/jpeg' })
    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(pendingWorkflow)
      .mockResolvedValueOnce({
        ...pendingWorkflow,
        croGas: {
          ...pendingWorkflow.croGas,
          status: 'confirmed_by_coordinator',
          quantityKg: '12.5',
          photos: {
            nameplate: {
              mediaId: 'cro-nameplate-confirmed',
              clientMediaId: null,
              previewUrl: '/cro-nameplate-confirmed.jpg',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-03-20T09:30:00.000Z',
            },
            scaleWithCylinder: {
              mediaId: 'cro-scale-confirmed',
              clientMediaId: null,
              previewUrl: '/cro-scale-confirmed.jpg',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-03-20T09:31:00.000Z',
            },
          },
        },
      })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toBeInTheDocument())
    await act(async () => {})
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input'), { target: { value: '12.5' } })
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-nameplate-file'), { target: { files: [nameplateFile] } })
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-scale-file'), { target: { files: [scaleFile] } })
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit'))

    await waitFor(() =>
      expect(confirmOrderV2CoordinatorCroGasMock).toHaveBeenCalledWith('order-1',
        expect.objectContaining({
          quantityKg: '12.5',
          nameplateFile,
          scaleWithCylinderFile: scaleFile,
        }),
      ),
    )
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-quantity')).toHaveTextContent('12.5 kg'))
  })

  test('shows CRO upload readiness and selected file names before submit', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())
    const scaleFile = new File(['scale'], 'waga-z-butla.jpg', { type: 'image/jpeg' })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-editor')).toBeInTheDocument())
    await act(async () => {})
    expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeDisabled()
    expect(screen.getByTestId('orders-v2-work-documentation-cro-upload-status-nameplate')).toHaveTextContent(
      'ordersV2.workDocumentation.cro.confirm.uploadHint.existing',
    )
    expect(screen.getByTestId('orders-v2-work-documentation-cro-upload-status-scaleWithCylinder')).toHaveTextContent(
      'ordersV2.workDocumentation.cro.confirm.uploadHint.missing',
    )

    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-scale-file'), { target: { files: [scaleFile] } })

    await waitFor(() =>
      expect(screen.getByTestId('orders-v2-work-documentation-cro-upload-status-scaleWithCylinder')).toHaveTextContent(
        'ordersV2.workDocumentation.cro.confirm.uploadHint.selected',
      ),
    )
    expect(screen.getByTestId('orders-v2-work-documentation-cro-upload-file-scaleWithCylinder')).toHaveTextContent('waga-z-butla.jpg')
  })

  test('keeps CRO editor values visible and shows error feedback when submit fails', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())
    confirmOrderV2CoordinatorCroGasMock.mockRejectedValueOnce(new Error('boom'))
    const scaleFile = new File(['scale'], 'waga-z-butla.jpg', { type: 'image/jpeg' })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-editor')).toBeInTheDocument())
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input'), { target: { value: '11.8' } })
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-scale-file'), { target: { files: [scaleFile] } })
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit'))

    await waitFor(() => expect(confirmOrderV2CoordinatorCroGasMock).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-error')).toHaveTextContent(
        'ordersV2.workDocumentation.cro.confirm.submitError',
      ),
    )
    expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toHaveValue('11.8')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-upload-file-scaleWithCylinder')).toHaveTextContent('waga-z-butla.jpg')
    expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeEnabled()
  })

  test('clears CRO local draft state when switching to another workDocumentation', async () => {
    const nameplateFile = new File(['nameplate'], 'tabliczka.jpg', { type: 'image/jpeg' })
    const scaleFile = new File(['scale'], 'waga-z-butla.jpg', { type: 'image/jpeg' })

    confirmOrderV2CoordinatorCroGasMock.mockRejectedValueOnce(new Error('submit failed'))
    getOrderV2Mock.mockImplementation(async (orderId: string) => createBaseOrder({
      orderId,
      orderNumber: orderId === 'order-2' ? 'ZL-2' : 'ZL-1',
    }))
    getOrderV2ForemanWorkflowMock.mockImplementation(async (orderId: string) => ({
      ...createPendingWorkflow(),
      orderId,
      croGas: {
        required: true,
        status: 'deferred_to_coordinator',
        quantityKg: orderId === 'order-2' ? '7.0' : null,
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    }))

    const { router } = renderPageWithRouter()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toBeInTheDocument())
    await act(async () => {})
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-input'), { target: { value: '11.8' } })
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-nameplate-file'), { target: { files: [nameplateFile] } })
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-cro-confirm-scale-file'), { target: { files: [scaleFile] } })
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-cro-confirm-submit'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-cro-confirm-error')).toBeInTheDocument())

    await act(async () => {
      await router.navigate('/orders-v2/orders/order-2/work-documentation')
    })

    await waitFor(() => expect(screen.getByText('ZL-2')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-confirm-input')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-confirm-error')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-upload-file-nameplate')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-upload-file-scaleWithCylinder')).not.toBeInTheDocument()
  })

  test('keeps pdf generation enabled while image previews are still loading because rendering moved to backend', async () => {
    const previewResolvers: Array<(value: { blob: Blob; contentType: string }) => void> = []
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      duringObjects: [],
      afterPhotos: [],
    })
    downloadOrderV2ForemanMediaPreviewMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          previewResolvers.push(resolve)
        }),
    )

    renderPage()

    await waitFor(() => expect(downloadOrderV2ForemanMediaPreviewMock).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('orders-v2-work-documentation-generate-pdf')).toBeEnabled()
    expect(screen.getAllByTestId('orders-v2-work-documentation-photo-loading')).toHaveLength(2)

    if (previewResolvers.length !== 2) {
      throw new Error('preview resolvers not captured')
    }

    for (const previewResolver of previewResolvers) {
      previewResolver({
        blob: new Blob(['preview'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
    }

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-generate-pdf')).toBeEnabled())
  })

  test('approves before photos from workDocumentation and refreshes workflow state', async () => {
    const pendingWorkflow = createPendingWorkflow()
    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(pendingWorkflow)
      .mockResolvedValueOnce({
        ...pendingWorkflow,
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: '2026-03-20T08:05:00.000Z' },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: '2026-03-20T08:05:00.000Z' },
      })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-confirm-before')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-confirm-before'))

    await waitFor(() =>
      expect(decideOrderV2ForemanBeforeDecisionMock).toHaveBeenCalledWith('order-1', {
        decision: 'approved',
        note: '',
      }),
    )
    await waitFor(() => expect(screen.queryByTestId('orders-v2-work-documentation-confirm-before')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.approved')
  })

  test('rejects before photos with a correction note from workDocumentation and refreshes workflow state', async () => {
    const pendingWorkflow = createPendingWorkflow()
    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(pendingWorkflow)
      .mockResolvedValueOnce({
        ...pendingWorkflow,
        beforePartnerConfirmation: {
          status: 'rejected',
          sentAt: '2026-03-20T08:00:00.000Z',
          confirmedAt: '2026-03-20T08:10:00.000Z',
          decisionNote: 'Dodaj szersze ujęcie wejścia',
        },
        beforeApproval: {
          state: 'rejected',
          submittedAt: '2026-03-20T08:00:00.000Z',
          approvedByRole: 'Koordynator',
          approvedAt: '2026-03-20T08:10:00.000Z',
        },
      })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-reject-before')).toBeDisabled())
    await waitFor(() => expect(getOrderV2ForemanWorkflowMock).toHaveBeenCalledTimes(1))

    const rejectBeforeNoteInput = screen.getByTestId('orders-v2-work-documentation-reject-before-note')
    await act(async () => {
      fireEvent.change(rejectBeforeNoteInput, {
        target: { value: 'Dodaj szersze ujęcie wejścia' },
      })
    })
    await waitFor(() =>
      expect(rejectBeforeNoteInput).toHaveValue('Dodaj szersze ujęcie wejścia'),
    )
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-reject-before')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-reject-before'))

    await waitFor(() => expect(decideOrderV2ForemanBeforeDecisionMock).toHaveBeenCalledWith('order-1', {
      decision: 'rejected',
      note: 'Dodaj szersze ujęcie wejścia',
    }))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-work-documentation-reject-before')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.rejected')
  })

  test('renders coordinator after actions and rejects after photos with required note', async () => {
    const pendingWorkflow = {
      ...createPendingWorkflow({ availableActions: ['confirm_after', 'reject_after'] }),
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: '2026-03-20T08:05:00.000Z' },
      beforeApproval: {
        state: 'approved',
        submittedAt: null,
        approvedByRole: 'Koordynator',
        approvedAt: '2026-03-20T08:05:00.000Z',
      },
      afterPartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-03-20T10:00:00.000Z',
        confirmedAt: null,
        decisionNote: null,
      },
      workflowProgress: {
        version: 3,
        currentStep: 'after',
        steps: [],
        availableActions: ['confirm_after', 'reject_after'],
      },
      afterPhotos: [
        {
          mediaId: 'after-room',
          context: 'after',
          clientMediaId: 'after-room',
          tagKind: 'preset',
          tagValue: 'Lokal po demontazu',
          additionalTags: [],
          storedPath: null,
          previewUrl: '/after-room.jpg',
          contentType: 'image/jpeg',
          size: 128,
          completedAt: '2026-03-20T10:00:00.000Z',
        },
        {
          mediaId: 'after-work-area',
          context: 'after',
          clientMediaId: 'after-work-area',
          tagKind: 'preset',
          tagValue: 'Miejsce po pracach',
          additionalTags: [],
          storedPath: null,
          previewUrl: '/after-work-area.jpg',
          contentType: 'image/jpeg',
          size: 128,
          completedAt: '2026-03-20T10:01:00.000Z',
        },
      ],
    }

    getOrderV2ForemanWorkflowMock
      .mockResolvedValueOnce(pendingWorkflow)
      .mockResolvedValueOnce({
        ...pendingWorkflow,
        afterPartnerConfirmation: {
          status: 'rejected',
          sentAt: '2026-03-20T10:00:00.000Z',
          confirmedAt: '2026-03-20T10:05:00.000Z',
          decisionNote: 'Dodaj szersze ujecie lokalu po demontazu',
        },
        workflowProgress: {
          version: 4,
          currentStep: 'after',
          steps: [],
          availableActions: [],
        },
      })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-confirm-after')).toBeEnabled())
    expect(screen.getByTestId('orders-v2-work-documentation-confirm-after-section')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-work-documentation-reject-after')).toBeDisabled()
    await act(async () => {})

    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-reject-after-note'), {
      target: { value: 'Dodaj szersze ujecie lokalu po demontazu' },
    })
    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-reject-after')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-reject-after'))

    await waitFor(() => expect(decideOrderV2ForemanAfterDecisionMock).toHaveBeenCalledWith('order-1', {
      decision: 'rejected',
      note: 'Dodaj szersze ujecie lokalu po demontazu',
    }))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-work-documentation-reject-after')).not.toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-after-section')).toHaveTextContent('Lokal po demontazu')
    expect(screen.getByTestId('orders-v2-work-documentation-after-section')).toHaveTextContent('Miejsce po pracach')
  })

  test('clears the before reject note when switching to another workDocumentation', async () => {
    getOrderV2Mock.mockImplementation(async (orderId: string) => createBaseOrder({
      orderId,
      orderNumber: orderId === 'order-2' ? 'ZL-2' : 'ZL-1',
    }))
    getOrderV2ForemanWorkflowMock.mockImplementation(async (orderId: string) => ({
      ...createPendingWorkflow(),
      orderId,
    }))

    const { router } = renderPageWithRouter()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-reject-before-note')).toBeInTheDocument())
    fireEvent.change(screen.getByTestId('orders-v2-work-documentation-reject-before-note'), {
      target: { value: 'Notatka z poprzedniego zlecenia' },
    })

    await act(async () => {
      await router.navigate('/orders-v2/orders/order-2/work-documentation')
    })

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-reject-before-note')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-reject-before-note')).toHaveValue('')
  })

  test('renders before approval decision metadata when before photos were approved', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: {
        state: 'approved',
        submittedAt: '2026-03-20T08:02:00.000Z',
        approvedByRole: 'Koordynator',
        approvedAt: '2026-03-20T08:05:00.000Z',
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-before-approved-by')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.approvedByRole')
    expect(screen.getByTestId('orders-v2-work-documentation-before-approved-by')).toHaveTextContent('Koordynator')
    expect(screen.getByTestId('orders-v2-work-documentation-before-approved-at')).toHaveTextContent('ordersV2.workDocumentation.beforeApproval.approvedAt')
    expect(screen.getByTestId('orders-v2-work-documentation-before-approved-at')).toHaveTextContent(
      formatLocalDateTimeToMinute('2026-03-20T08:05:00.000Z', 'pl') ?? '2026-03-20T08:05:00.000Z',
    )
  })

  test('does not render approval metadata labels when Start prac was rejected', async () => {
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: {
        state: 'rejected',
        submittedAt: '2026-03-20T08:02:00.000Z',
        approvedByRole: 'Koordynator',
        approvedAt: '2026-03-20T08:05:00.000Z',
      },
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-before-approval')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-work-documentation-before-approved-by')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-before-approved-at')).not.toBeInTheDocument()
  })

  test('generates backend pdf, refreshes details, and downloads current pdf from separate action', async () => {
    getOrderV2Mock.mockResolvedValue(
      createBaseOrder({
        stageData: {
          execution: {
            generatedWorkDocumentationPdf: {
              fileName: 'work-documentation.pdf',
              generatedAtUtc: '2026-03-20T10:00:00.000Z',
              generatedByUserId: 'acc-1',
              sourceFingerprint: 'fp-1',
              isDraft: false,
              isStale: false,
              status: 'current',
            },
            workDocumentationApproval: {
              state: 'approved',
              approvedAtUtc: '2026-03-20T10:10:00.000Z',
              approvedByUserId: 'acc-1',
              approvedSourceFingerprint: 'fp-1',
              isValid: true,
            },
          },
        },
      }),
    )
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: null, approvedAt: null },
      stepStatuses: { before: 'done', during: 'done', after: 'done' },
      nextAction: 'ReturnToList',
      foremanCompletionState: 'done',
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      croGas: undefined,
      duringObjects: [
        {
          objectId: 'object-1',
          name: 'Szafa',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-generate-pdf')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-generate-pdf'))

    await waitFor(() => expect(generateOrderV2GeneratedWorkDocumentationPdfMock).toHaveBeenCalledTimes(1))
    expect(generateOrderV2GeneratedWorkDocumentationPdfMock).toHaveBeenCalledWith('order-1')
    expect(downloadOrderV2GeneratedWorkDocumentationPdfMock).not.toHaveBeenCalled()
    expect(saveBlobAsFileMock).not.toHaveBeenCalled()
    await waitFor(() => expect(getOrderV2Mock).toHaveBeenCalledTimes(2))

    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-download-current-pdf'))

    await waitFor(() => expect(downloadOrderV2GeneratedWorkDocumentationPdfMock).toHaveBeenCalledTimes(1))
    expect(downloadOrderV2GeneratedWorkDocumentationPdfMock).toHaveBeenCalledWith('order-1')
    await waitFor(() => expect(saveBlobAsFileMock).toHaveBeenCalledTimes(1))
    expect(saveBlobAsFileMock).toHaveBeenCalledWith(expect.any(Blob), 'dokumentacja-prac-ZL-1-roboczy.pdf')
  })

  test('shows generate PDF approval hint when foreman work is complete but current pdf is missing', async () => {
    getOrderV2Mock.mockResolvedValue(createBaseOrder())
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: null, approvedAt: null },
      stepStatuses: { before: 'done', during: 'done', after: 'done' },
      nextAction: 'ReturnToList',
      foremanCompletionState: 'done',
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      afterPartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      workflowProgress: { version: 1, currentStep: 'done', steps: [], availableActions: ['return_to_list'] },
      croGas: undefined,
      duringObjects: [
        {
          objectId: 'object-1',
          name: 'Szafa',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back-1.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-generate-pdf')).toBeEnabled())
    expect(screen.getByTestId('orders-v2-work-documentation-approve')).toBeDisabled()
    expect(screen.getByTestId('orders-v2-work-documentation-approve-hint')).toHaveTextContent(
      'ordersV2.workDocumentation.approvalHints.generatePdf',
    )
  })

  test('keeps foreman approval hint before all field work is complete even when pdf is missing', async () => {
    getOrderV2Mock.mockResolvedValue(createBaseOrder())
    getOrderV2ForemanWorkflowMock.mockResolvedValue(createPendingWorkflow())

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-approve')).toBeDisabled())
    expect(screen.getByTestId('orders-v2-work-documentation-approve-hint')).toHaveTextContent(
      'ordersV2.workDocumentation.approvalHints.foreman',
    )
  })

  test('approves workDocumentation when current generated pdf exists', async () => {
    getOrderV2Mock.mockResolvedValue(
      createBaseOrder({
        stageData: {
          execution: {
            generatedWorkDocumentationPdf: {
              fileName: 'work-documentation.pdf',
              generatedAtUtc: '2026-03-20T10:00:00.000Z',
              generatedByUserId: 'acc-1',
              sourceFingerprint: 'fp-1',
              isDraft: false,
              isStale: false,
              status: 'current',
            },
            workDocumentationApproval: {
              state: 'not_approved',
              approvedAtUtc: null,
              approvedByUserId: null,
              approvedSourceFingerprint: null,
              isValid: false,
            },
          },
        },
      }),
    )
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: null, approvedAt: null },
      stepStatuses: { before: 'done', during: 'done', after: 'done' },
      nextAction: 'ReturnToList',
      foremanCompletionState: 'done',
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      croGas: {
        required: true,
        status: 'confirmed_by_coordinator',
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-nameplate-approved',
            clientMediaId: null,
            previewUrl: '/cro-nameplate-approved.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:30:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-scale-approved',
            clientMediaId: null,
            previewUrl: '/cro-scale-approved.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:31:00.000Z',
          },
        },
      },
      duringObjects: [
        {
          objectId: 'object-1',
          name: 'Szafa',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'done', mediaId: 'front', clientMediaId: 'front', previewUrl: '/front.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'left', clientMediaId: 'left', previewUrl: '/left.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'right', clientMediaId: 'right', previewUrl: '/right.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'back', clientMediaId: 'back', previewUrl: '/back.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-approve')).toBeEnabled())
    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-approve'))
    await waitFor(() => expect(approveOrderV2WorkDocumentationMock).toHaveBeenCalledWith('order-1'))
  })

  test('does not allow approving the same current workDocumentation PDF again', async () => {
    getOrderV2Mock.mockResolvedValue(
      createBaseOrder({
        stageData: {
          execution: {
            generatedWorkDocumentationPdf: {
              fileName: 'work-documentation.pdf',
              generatedAtUtc: '2026-03-20T10:00:00.000Z',
              generatedByUserId: 'acc-1',
              sourceFingerprint: 'fp-1',
              isDraft: false,
              isStale: false,
              status: 'current',
            },
            workDocumentationApproval: {
              state: 'approved',
              approvedAtUtc: '2026-03-20T10:10:00.000Z',
              approvedByUserId: 'acc-1',
              approvedSourceFingerprint: 'fp-1',
              isValid: true,
            },
          },
        },
      }),
    )
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: null, approvedAt: null },
      stepStatuses: { before: 'done', during: 'done', after: 'done' },
      nextAction: 'ReturnToList',
      foremanCompletionState: 'done',
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      afterPartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
      workflowProgress: { version: 1, currentStep: 'done', steps: [], availableActions: ['return_to_list'] },
      croGas: undefined,
      duringObjects: [
        {
          objectId: 'object-1',
          name: 'Szafa',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'done', mediaId: 'front', clientMediaId: 'front', previewUrl: '/front.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'left', clientMediaId: 'left', previewUrl: '/left.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'right', clientMediaId: 'right', previewUrl: '/right.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'back', clientMediaId: 'back', previewUrl: '/back.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => {
      expect(screen.getByTestId('orders-v2-work-documentation-coordinator-approval')).toHaveTextContent(
        'ordersV2.workDocumentation.coordinatorApproval.approved',
      )
    })
    expect(screen.getByTestId('orders-v2-work-documentation-banner')).toHaveTextContent('ordersV2.workDocumentation.banner.approved')
    expect(screen.getByTestId('orders-v2-work-documentation-approve')).toBeDisabled()
    expect(screen.queryByTestId('orders-v2-work-documentation-approve-hint')).not.toBeInTheDocument()
  })

  test('switches workDocumentation page to readonly after PDF is sealed and downloads final file', async () => {
    getOrderV2Mock.mockResolvedValue(
      createBaseOrder({
        formStage: 'WystawianieFaktury',
        businessStatus: 'WystawianieFaktury',
        stageData: {
          execution: {
            generatedWorkDocumentationPdf: {
              fileName: 'work-documentation.pdf',
              generatedAtUtc: '2026-03-20T10:00:00.000Z',
              generatedByUserId: 'acc-1',
              sourceFingerprint: 'fp-1',
              isDraft: false,
              isStale: false,
              status: 'current',
            },
            workDocumentationApproval: {
              state: 'approved',
              approvedAtUtc: '2026-03-20T10:10:00.000Z',
              approvedByUserId: 'acc-1',
              approvedSourceFingerprint: 'fp-1',
              isValid: true,
            },
          },
          invoice: {
            invoiceIssued: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            sealedWorkDocumentationPdf: {
              fileName: 'dokumentacja-prac-ZL-1-finalny.pdf',
              storedPath: 'orders/order-1/work-documentation/sealed/dokumentacja-prac-ZL-1-finalny.pdf',
              sealedAtUtc: '2026-03-20T10:20:00.000Z',
              sealedByUserId: 'acc-1',
              status: 'sealed',
            },
          },
        },
      }),
    )
    getOrderV2ForemanWorkflowMock.mockResolvedValue({
      ...createPendingWorkflow(),
      beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: '2026-03-20T08:05:00.000Z' },
      stepStatuses: { before: 'done', during: 'done', after: 'done' },
      nextAction: 'ReturnToList',
      foremanCompletionState: 'done',
      beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: '2026-03-20T08:05:00.000Z' },
      croGas: {
        required: true,
        status: 'confirmed_by_coordinator',
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'cro-nameplate-final',
            clientMediaId: null,
            previewUrl: '/cro-nameplate-final.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:30:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'cro-scale-final',
            clientMediaId: null,
            previewUrl: '/cro-scale-final.jpg',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-03-20T09:31:00.000Z',
          },
        },
      },
      duringObjects: [
        {
          objectId: 'object-1',
          name: 'Szafa',
          createdAt: '2026-03-20T09:00:00.000Z',
          shots: {
            front: { status: 'done', mediaId: 'front', clientMediaId: 'front', previewUrl: '/front.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            left: { status: 'done', mediaId: 'left', clientMediaId: 'left', previewUrl: '/left.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            right: { status: 'done', mediaId: 'right', clientMediaId: 'right', previewUrl: '/right.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
            back: { status: 'done', mediaId: 'back', clientMediaId: 'back', previewUrl: '/back.jpg', storedPath: null, completedAt: null, contentType: 'image/jpeg' },
          },
          extraPhotos: [],
        },
      ],
    })

    renderPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-work-documentation-sealed-banner')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-work-documentation-sealed-banner')).toHaveTextContent('ordersV2.workDocumentation.banner.sealed')
    expect(screen.queryByTestId('orders-v2-work-documentation-generate-pdf')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-approve')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-work-documentation-cro-confirm-submit')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-work-documentation-download-sealed-pdf'))

    await waitFor(() => expect(downloadOrderV2SealedWorkDocumentationPdfMock).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(saveBlobAsFileMock).toHaveBeenCalledWith(expect.any(Blob), 'dokumentacja-prac-ZL-1-finalny.pdf'))
  })
})
