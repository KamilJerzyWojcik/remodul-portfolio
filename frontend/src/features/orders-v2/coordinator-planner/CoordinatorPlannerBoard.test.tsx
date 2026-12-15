import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CoordinatorPlannerBoard } from './CoordinatorPlannerBoard'
import type { OrdersV2CoordinatorPlannerItem } from '../ordersV2Api'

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

describe('CoordinatorPlannerBoard', () => {
  const scrollToMock = vi.fn()
  const scrollIntoViewMock = vi.fn()

  beforeEach(() => {
    scrollToMock.mockReset()
    scrollIntoViewMock.mockReset()
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 800,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollToMock,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoViewMock,
    })
  })

  test('renders board rows and keeps card selection + manual day scroll behavior', async () => {
    render(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 1,
            unassignedCount: 1,
          },
          {
            iso: '2026-03-10',
            isToday: false,
            loadCount: 1,
            assignedCount: 1,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [makeBoardItem()],
          '2026-03-10': [],
        }}
        foremanRows={[
          {
            laneId: 'lane-foreman-1',
            lanePrimaryLabel: 'Jan Brygadzista',
            laneSecondaryLabel: 'Wlasna ekipa',
            slotByDay: {
              '2026-03-09': [],
              '2026-03-10': [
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
              ],
            },
            assignedDayCount: 1,
          },
        ]}
        firstForemanLaneId="lane-foreman-1"
        selectedOrderId="order-2"
        scrollRequest={{ iso: '2026-03-10', token: 1 }}
        onSelectOrder={vi.fn()}
      />,
    )

    expect(screen.getByTestId('orders-v2-coordinator-planner-board')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-lane-unassigned')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-lane-foreman')).toHaveTextContent('Jan Brygadzista')
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-total-lane-foreman-1')).toHaveTextContent('1')
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-2')).toHaveClass('border-primary')

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-planner-scroll-forward'))
    expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }))

    expect(scrollIntoViewMock).not.toHaveBeenCalled()

    await waitFor(() =>
      expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' })),
    )
  })

  test('renders all cards assigned to the same foreman on the same day', () => {
    render(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 2,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [],
        }}
        foremanRows={[
          {
            laneId: 'lane-foreman-1',
            lanePrimaryLabel: 'Jan Brygadzista',
            laneSecondaryLabel: 'Wlasna ekipa',
            slotByDay: {
              '2026-03-09': [
                makeBoardItem({
                  orderId: 'order-2',
                  orderNumber: 'ZLV2-2',
                  laneKind: 'foreman',
                  laneId: 'lane-foreman-1',
                  lanePrimaryLabel: 'Jan Brygadzista',
                  laneSecondaryLabel: 'Wlasna ekipa',
                  foremanLabel: 'Jan Brygadzista',
                }),
                makeBoardItem({
                  orderId: 'order-3',
                  orderNumber: 'ZLV2-3',
                  plannerBadge: 'MissingEstimate',
                  plannerHint: 'ordersV2.coordinatorPlanner.hint.missingEstimate',
                  laneKind: 'foreman',
                  laneId: 'lane-foreman-1',
                  lanePrimaryLabel: 'Jan Brygadzista',
                  laneSecondaryLabel: 'Wlasna ekipa',
                  foremanLabel: 'Jan Brygadzista',
                }),
              ],
            },
            assignedDayCount: 2,
          },
        ]}
        firstForemanLaneId="lane-foreman-1"
        selectedOrderId=""
        scrollRequest={null}
        onSelectOrder={vi.fn()}
      />,
    )

    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-2')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-card-order-3')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-coordinator-planner-lane-total-lane-foreman-1')).toHaveTextContent('2')
  })

  test('reveals the board section before horizontal scroll when scroll target is outside viewport', async () => {
    const { rerender } = render(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 1,
            unassignedCount: 1,
          },
          {
            iso: '2026-03-10',
            isToday: false,
            loadCount: 1,
            assignedCount: 1,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [makeBoardItem()],
          '2026-03-10': [],
        }}
        foremanRows={[]}
        firstForemanLaneId={null}
        selectedOrderId=""
        scrollRequest={null}
        onSelectOrder={vi.fn()}
      />,
    )

    const board = screen.getByTestId('orders-v2-coordinator-planner-board')
    const dayHeader = screen.getByTestId('orders-v2-coordinator-planner-day-2026-03-10')
    const scroller = board.querySelector<HTMLDivElement>('.hide-scrollbar')

    expect(scroller).not.toBeNull()
    if (!scroller) {
      throw new Error('Expected planner scroller to be rendered')
    }

    setClientMetrics(scroller, { clientWidth: 400, scrollWidth: 1200, scrollLeft: 0 })
    setBoundingClientRect(board, { top: 920, bottom: 1480, left: 0, right: 640, width: 640, height: 560 })
    setBoundingClientRect(scroller, { top: 980, bottom: 1320, left: 100, right: 500, width: 400, height: 340 })
    setBoundingClientRect(dayHeader, { top: 1000, bottom: 1104, left: 520, right: 628, width: 108, height: 104 })

    rerender(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 1,
            unassignedCount: 1,
          },
          {
            iso: '2026-03-10',
            isToday: false,
            loadCount: 1,
            assignedCount: 1,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [makeBoardItem()],
          '2026-03-10': [],
        }}
        foremanRows={[]}
        firstForemanLaneId={null}
        selectedOrderId=""
        scrollRequest={{ iso: '2026-03-10', token: 1 }}
        onSelectOrder={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(scrollIntoViewMock).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth', block: 'start' }))
      expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ left: 274, behavior: 'smooth' }))
    })
  })

  test('skips section reveal when the board is already visible and only scrolls horizontally', async () => {
    const { rerender } = render(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 1,
            unassignedCount: 1,
          },
          {
            iso: '2026-03-10',
            isToday: false,
            loadCount: 1,
            assignedCount: 1,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [makeBoardItem()],
          '2026-03-10': [],
        }}
        foremanRows={[]}
        firstForemanLaneId={null}
        selectedOrderId=""
        scrollRequest={null}
        onSelectOrder={vi.fn()}
      />,
    )

    const board = screen.getByTestId('orders-v2-coordinator-planner-board')
    const dayHeader = screen.getByTestId('orders-v2-coordinator-planner-day-2026-03-10')
    const scroller = board.querySelector<HTMLDivElement>('.hide-scrollbar')

    expect(scroller).not.toBeNull()
    if (!scroller) {
      throw new Error('Expected planner scroller to be rendered')
    }

    setClientMetrics(scroller, { clientWidth: 400, scrollWidth: 1200, scrollLeft: 0 })
    setBoundingClientRect(board, { top: 120, bottom: 680, left: 0, right: 640, width: 640, height: 560 })
    setBoundingClientRect(scroller, { top: 180, bottom: 520, left: 100, right: 500, width: 400, height: 340 })
    setBoundingClientRect(dayHeader, { top: 200, bottom: 304, left: 520, right: 628, width: 108, height: 104 })

    rerender(
      <CoordinatorPlannerBoard
        t={(key) => key}
        language="pl"
        days={[
          {
            iso: '2026-03-09',
            isToday: true,
            loadCount: 2,
            assignedCount: 1,
            unassignedCount: 1,
          },
          {
            iso: '2026-03-10',
            isToday: false,
            loadCount: 1,
            assignedCount: 1,
            unassignedCount: 0,
          },
        ]}
        unassignedByDay={{
          '2026-03-09': [makeBoardItem()],
          '2026-03-10': [],
        }}
        foremanRows={[]}
        firstForemanLaneId={null}
        selectedOrderId=""
        scrollRequest={{ iso: '2026-03-10', token: 2 }}
        onSelectOrder={vi.fn()}
      />,
    )

    await waitFor(() =>
      expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ left: 274, behavior: 'smooth' })),
    )
    expect(scrollIntoViewMock).not.toHaveBeenCalled()
  })
})

function setBoundingClientRect(
  element: Element,
  rect: {
    top: number
    bottom: number
    left: number
    right: number
    width: number
    height: number
  },
) {
  Object.defineProperty(element, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      ...rect,
      x: rect.left,
      y: rect.top,
      toJSON: () => rect,
    }),
  })
}

function setClientMetrics(
  element: HTMLElement,
  metrics: {
    clientWidth: number
    scrollWidth: number
    scrollLeft: number
  },
) {
  Object.defineProperty(element, 'clientWidth', {
    configurable: true,
    value: metrics.clientWidth,
  })
  Object.defineProperty(element, 'scrollWidth', {
    configurable: true,
    value: metrics.scrollWidth,
  })
  Object.defineProperty(element, 'scrollLeft', {
    configurable: true,
    value: metrics.scrollLeft,
    writable: true,
  })
}
