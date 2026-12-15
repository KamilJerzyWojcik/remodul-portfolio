import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { OrdersV2CoordinatorCroPage } from './OrdersV2CoordinatorCroPage'

const listOrderV2CoordinatorCroBoardMock = vi.fn()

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
    listOrderV2CoordinatorCroBoard: (...args: unknown[]) => listOrderV2CoordinatorCroBoardMock(...args),
  }
})

describe('OrdersV2CoordinatorCroPage', () => {
  beforeEach(() => {
    listOrderV2CoordinatorCroBoardMock.mockReset()
  })

  test('renders CRO rows and summary total', async () => {
    listOrderV2CoordinatorCroBoardMock.mockResolvedValue({
      rows: [
        {
          orderId: 'order-1',
          orderNumber: 'ZLV2-1',
          executionDate: '2026-03-11',
          locationLabel: 'Warszawa, ul. Gazowa 11',
          status: 'measured',
          quantityKg: '12.5',
        },
        {
          orderId: 'order-2',
          orderNumber: 'ZLV2-2',
          executionDate: '2026-03-12',
          locationLabel: 'Lodz, ul. Gazowa 19',
          status: 'deferred_to_coordinator',
          quantityKg: null,
        },
      ],
      summary: {
        totalKg: '12.5',
      },
    })

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorCroPage todayOverrideIso="2026-03-21" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-cro-table')).toBeInTheDocument())
    expect(listOrderV2CoordinatorCroBoardMock).toHaveBeenCalledWith({
      from: '2026-03-21',
      to: '2026-04-03',
    })

    const table = screen.getByTestId('orders-v2-coordinator-cro-table')
    expect(within(table).getByTestId('orders-v2-coordinator-cro-row-order-1')).toHaveTextContent('ZLV2-1')
    expect(within(table).getByTestId('orders-v2-coordinator-cro-row-order-2')).toHaveTextContent('ordersV2.coordinatorCro.quantityPending')
    expect(within(table).getByTestId('orders-v2-coordinator-cro-row-action-order-2')).toHaveTextContent('ordersV2.coordinatorCro.actionRequired')
    expect(screen.getByTestId('orders-v2-coordinator-cro-total')).toHaveTextContent('12.5')
  })

  test('changing range reloads board with selected dates', async () => {
    listOrderV2CoordinatorCroBoardMock.mockResolvedValue({
      rows: [],
      summary: {
        totalKg: '0',
      },
    })

    render(
      <MemoryRouter>
        <OrdersV2CoordinatorCroPage todayOverrideIso="2026-03-21" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(listOrderV2CoordinatorCroBoardMock).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByTestId('orders-v2-coordinator-cro-filters-toggle'))
    fireEvent.change(screen.getByTestId('orders-v2-coordinator-cro-from'), { target: { value: '2026-03-01' } })
    fireEvent.change(screen.getByTestId('orders-v2-coordinator-cro-to'), { target: { value: '2026-03-15' } })
    fireEvent.click(screen.getByTestId('orders-v2-coordinator-cro-apply'))

    await waitFor(() =>
      expect(listOrderV2CoordinatorCroBoardMock).toHaveBeenLastCalledWith({
        from: '2026-03-01',
        to: '2026-03-15',
      }),
    )
  })
})
