import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { OrdersV2PlanningCalendarPage } from './OrdersV2PlanningCalendarPage'

const listOrderV2PlanningCalendarMock = vi.fn()
const listOrderV2PlanningCalendarFutureMock = vi.fn()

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
    listOrderV2PlanningCalendar: (...args: unknown[]) => listOrderV2PlanningCalendarMock(...args),
    listOrderV2PlanningCalendarFuture: (...args: unknown[]) => listOrderV2PlanningCalendarFutureMock(...args),
  }
})

function makeEntry(overrides?: Partial<Record<string, unknown>>) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-01',
    locationLabel: 'Warszawa, ul. Kwiatowa 2',
    specialistLabel: 'Specjalista 1',
    partnerLabel: 'Partner 1',
    businessStatus: 'DoUzupelnienia',
    calendarCompletenessStatus: 'MissingDetails',
    estimateProvided: false,
    subcontractorAssigned: false,
    crewReady: false,
    ...overrides,
  }
}

describe('OrdersV2PlanningCalendarPage', () => {
  beforeEach(() => {
    listOrderV2PlanningCalendarMock.mockReset()
    listOrderV2PlanningCalendarFutureMock.mockReset()
  })

  test('renders 14-day calendar grid with details panel and KPI', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({ orderId: 'order-1', orderNumber: 'ZLV2-1', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'order-2', orderNumber: 'ZLV2-2', executionDate: '2026-03-02', calendarCompletenessStatus: 'MissingEstimate' }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-calendar')).toBeInTheDocument())
    expect(screen.getByText('ordersV2.planning.titleCoordinator')).toBeInTheDocument()
    expect(screen.getByText('ordersV2.planning.subtitleCoordinator')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^orders-v2-planning-grid-day-\d{4}-\d{2}-\d{2}$/)).toHaveLength(14)
    expect(screen.getByTestId('orders-v2-planning-kpi-today')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-day-panel')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-day-panel')).toHaveTextContent('ZLV2-1')
  })

  test('navigates by 7-day windows and reset works with today button', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-nav-next-week')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-planning-grid-day-2026-03-01')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-planning-nav-next-week'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-grid-day-2026-03-08')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-planning-grid-day-2026-03-01')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-planning-nav-today'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-grid-day-2026-03-01')).toBeInTheDocument())
  })

  test('selects day and keeps critical statuses sorted first in day panel', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({ orderId: 'order-complete', orderNumber: 'ZLV2-3', executionDate: '2026-03-03', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'order-missing-estimate', orderNumber: 'ZLV2-2', executionDate: '2026-03-03', calendarCompletenessStatus: 'MissingEstimate' }),
      makeEntry({ orderId: 'order-missing-details', orderNumber: 'ZLV2-1', executionDate: '2026-03-03', calendarCompletenessStatus: 'MissingDetails' }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-grid-day-2026-03-03')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-planning-grid-day-2026-03-03'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-day-panel')).toBeInTheDocument())
    const panel = screen.getByTestId('orders-v2-planning-day-panel')
    const rows = within(panel).getAllByTestId('orders-v2-planning-day-panel-entry')
    expect(rows[0]).toHaveTextContent('ZLV2-1')
    expect(rows[1]).toHaveTextContent('ZLV2-2')
    expect(rows[2]).toHaveTextContent('ZLV2-3')
  })

  test('renders future list only for days with orders and show full day updates details panel', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([
      makeEntry({ orderId: 'future-order-1', orderNumber: 'ZLV2-F1', executionDate: '2026-03-20', calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'future-order-2', orderNumber: 'ZLV2-F2', executionDate: '2026-03-20', calendarCompletenessStatus: 'Invoiced' }),
      makeEntry({ orderId: 'future-order-3', orderNumber: 'ZLV2-F3', executionDate: '2026-03-21', calendarCompletenessStatus: 'Complete' }),
    ])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-future-toggle')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-planning-future-toggle'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-future-summary')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-planning-future-day-card-2026-03-20')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-future-day-card-2026-03-21')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-planning-future-day-card-2026-03-22')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-planning-future-show-day-2026-03-20'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-day-panel')).toHaveTextContent('ZLV2-F1'))
    expect(screen.getByTestId('orders-v2-planning-day-panel')).toHaveTextContent('ZLV2-F2')
  })

  test('filters selected day panel to critical entries only', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({ orderId: 'order-complete', orderNumber: 'ZLV2-C', executionDate: '2026-03-01', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'order-missing-estimate', orderNumber: 'ZLV2-B', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingEstimate' }),
      makeEntry({ orderId: 'order-missing-details', orderNumber: 'ZLV2-A', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingDetails' }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-day-panel')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-planning-day-filter-critical'))
    const panel = screen.getByTestId('orders-v2-planning-day-panel')

    expect(within(panel).getByText('ZLV2-A')).toBeInTheDocument()
    expect(within(panel).getByText('ZLV2-B')).toBeInTheDocument()
    expect(within(panel).queryByText('ZLV2-C')).not.toBeInTheDocument()
  })

  test('opens future day modal with full list and allows closing it', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([
      makeEntry({ orderId: 'future-order-1', orderNumber: 'ZLV2-F1', executionDate: '2026-03-20', calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'future-order-2', orderNumber: 'ZLV2-F2', executionDate: '2026-03-20', calendarCompletenessStatus: 'MissingEstimate' }),
      makeEntry({ orderId: 'future-order-3', orderNumber: 'ZLV2-F3', executionDate: '2026-03-20', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'future-order-4', orderNumber: 'ZLV2-F4', executionDate: '2026-03-20', calendarCompletenessStatus: 'Invoiced' }),
    ])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-future-toggle')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-planning-future-toggle'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-future-show-day-2026-03-20')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-planning-future-show-day-2026-03-20'))

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-day-modal')).toBeInTheDocument())
    const modal = screen.getByTestId('orders-v2-planning-day-modal')
    expect(within(modal).getAllByTestId('orders-v2-planning-day-modal-entry')).toHaveLength(4)
    expect(within(modal).getByText('ZLV2-F1')).toBeInTheDocument()
    expect(within(modal).getByText('ZLV2-F4')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-planning-day-modal-close'))
    await waitFor(() => expect(screen.queryByTestId('orders-v2-planning-day-modal')).not.toBeInTheDocument())
  })

  test('shows next-step hints for critical statuses in priority queue and day panel', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({ orderId: 'order-critical-a', orderNumber: 'ZLV2-A', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'order-critical-b', orderNumber: 'ZLV2-B', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingEstimate' }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-priority-next-step-order-critical-a')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-planning-priority-next-step-order-critical-a')).toHaveTextContent('ordersV2.planning.nextStep.fillDetails')
    expect(screen.getByTestId('orders-v2-planning-priority-next-step-order-critical-b')).toHaveTextContent('ordersV2.planning.nextStep.addEstimate')
    expect(screen.getByTestId('orders-v2-planning-day-panel-next-step-order-critical-a')).toHaveTextContent('ordersV2.planning.nextStep.fillDetails')
  })

  test('koordynator widzi today board z bucketami procesu i fokusami dnia', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({
        orderId: 'order-t72',
        orderNumber: 'ZLV2-T72',
        executionDate: '2026-03-01',
        businessStatus: 'Kara72h',
        calendarCompletenessStatus: 'MissingDetails',
      }),
      makeEntry({
        orderId: 'order-estimate',
        orderNumber: 'ZLV2-EST',
        executionDate: '2026-03-02',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
      }),
      makeEntry({
        orderId: 'order-delegate',
        orderNumber: 'ZLV2-DEL',
        executionDate: '2026-03-02',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
      }),
      makeEntry({
        orderId: 'order-crew',
        orderNumber: 'ZLV2-CREW',
        executionDate: '2026-03-02',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
        estimateProvided: true,
        subcontractorAssigned: false,
        crewReady: false,
      }),
      makeEntry({
        orderId: 'order-ready',
        orderNumber: 'ZLV2-READY',
        executionDate: '2026-03-02',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'Complete',
        estimateProvided: true,
        crewReady: true,
      }),
      makeEntry({
        orderId: 'order-work-documentation',
        orderNumber: 'ZLV2-PROT',
        executionDate: '2026-03-03',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'AwaitingModernizationProtocol',
      }),
      makeEntry({
        orderId: 'order-invoice',
        orderNumber: 'ZLV2-INV',
        executionDate: '2026-03-04',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'Complete',
      }),
      makeEntry({
        orderId: 'order-payment',
        orderNumber: 'ZLV2-PAY',
        executionDate: '2026-03-05',
        businessStatus: 'FakturaWystawiona',
        calendarCompletenessStatus: 'Invoiced',
      }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-today-board')).toBeInTheDocument())

    const board = screen.getByTestId('orders-v2-planning-today-board')
    expect(within(board).getByTestId('orders-v2-planning-summary-waiting-specialist-count')).toHaveTextContent('1')
    expect(within(board).getByTestId('orders-v2-planning-summary-estimate-and-crew-count')).toHaveTextContent('2')
    expect(within(board).getByTestId('orders-v2-planning-summary-missing-crew-count')).toHaveTextContent('1')
    expect(within(board).getByTestId('orders-v2-planning-summary-missing-work-documentations-count')).toHaveTextContent('1')
    expect(within(board).getByTestId('orders-v2-planning-summary-ready-to-invoice-count')).toHaveTextContent('1')
    expect(within(board).getByTestId('orders-v2-planning-summary-action-ready-to-invoice')).toHaveTextContent(
      'ordersV2.planning.todayBoard.action.issueInvoice',
    )

    expect(within(board).getByTestId('orders-v2-planning-quick-paths')).toBeInTheDocument()
    expect(within(board).getByTestId('orders-v2-planning-quick-path-delegate-count')).toHaveTextContent('2')
    expect(within(board).getByTestId('orders-v2-planning-quick-path-start-execution-count')).toHaveTextContent('1')
    expect(within(board).getByTestId('orders-v2-planning-quick-path-action-delegate')).toHaveTextContent(
      'ordersV2.planning.todayBoard.action.delegate',
    )
    expect(within(board).getByTestId('orders-v2-planning-quick-path-action-start-execution')).toHaveTextContent(
      'ordersV2.planning.todayBoard.action.startExecution',
    )

    expect(screen.getByTestId('orders-v2-planning-focus-t72-risk')).toHaveTextContent('ZLV2-T72')
    expect(screen.getByTestId('orders-v2-planning-focus-missing-crew')).toHaveTextContent('ZLV2-CREW')
    expect(screen.getByTestId('orders-v2-planning-focus-awaiting-payment')).toHaveTextContent('ZLV2-PAY')
  })

  test('pokazuje status i nastepny krok dla oczekiwania na protokol modernizacji', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({
        orderId: 'order-awaiting-modernization-protocol',
        orderNumber: 'ZLV2-SIGN-1',
        executionDate: '2026-03-01',
        calendarCompletenessStatus: 'AwaitingModernizationProtocol',
      }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-day-panel')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-planning-entry-status-order-awaiting-modernization-protocol')).toHaveTextContent(
      'ordersV2.planning.status.awaitingModernizationProtocol',
    )
    expect(screen.getByTestId('orders-v2-planning-day-panel-next-step-order-awaiting-modernization-protocol')).toHaveTextContent(
      'ordersV2.planning.nextStep.awaitModernizationProtocol',
    )
  })

  test('renders grid cells with compact preview and only non-zero status chips', async () => {
    listOrderV2PlanningCalendarMock.mockResolvedValue([
      makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', executionDate: '2026-03-01', calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'order-b', orderNumber: 'ZLV2-B', executionDate: '2026-03-01', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'order-c', orderNumber: 'ZLV2-C', executionDate: '2026-03-01', calendarCompletenessStatus: 'Complete' }),
    ])
    listOrderV2PlanningCalendarFutureMock.mockResolvedValue([])

    render(
      <MemoryRouter>
        <OrdersV2PlanningCalendarPage ordersRole="Koordynator" todayOverrideIso="2026-03-01" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-planning-grid-day-2026-03-01')).toBeInTheDocument())
    const dayWithOrders = screen.getByTestId('orders-v2-planning-grid-day-2026-03-01')

    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-status-2026-03-01-missing-details')).toBeInTheDocument()
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-status-2026-03-01-complete')).toBeInTheDocument()
    expect(within(dayWithOrders).queryByTestId('orders-v2-planning-grid-status-2026-03-01-missing-estimate')).not.toBeInTheDocument()
    expect(within(dayWithOrders).queryByTestId('orders-v2-planning-grid-status-2026-03-01-invoiced')).not.toBeInTheDocument()

    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-day-count-2026-03-01')).toBeInTheDocument()
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-relative-2026-03-01')).toHaveClass('whitespace-nowrap')
    expect(within(dayWithOrders).getAllByTestId('orders-v2-planning-grid-preview-item')).toHaveLength(1)
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-preview-location-order-a')).toHaveTextContent('Warszawa, ul. Kwiatowa 2')
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-preview-more-2026-03-01')).toHaveTextContent('+2')

    const emptyDay = screen.getByTestId('orders-v2-planning-grid-day-2026-03-02')
    expect(within(emptyDay).queryByTestId(/orders-v2-planning-grid-status-2026-03-02-.+/)).not.toBeInTheDocument()
    expect(within(emptyDay).queryByTestId('orders-v2-planning-grid-day-count-2026-03-02')).not.toBeInTheDocument()
  })
})

