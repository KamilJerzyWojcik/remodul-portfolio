// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { OrdersV2DashboardPage } from './OrdersV2DashboardPage'

const listOrdersV2Mock = vi.fn()

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    language: 'pl',
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Client',
      ordersRole: 'Specjalista',
      accountId: 'acc-1',
      companyName: 'Test',
    },
  }),
}))

vi.mock('../auth/authErrors', () => ({
  isApiError: () => false,
}))

vi.mock('./ordersV2Api', () => ({
  listOrdersV2: (...args: unknown[]) => listOrdersV2Mock(...args),
}))

function makeRow(orderId: string, businessStatus: string) {
  return {
    orderId,
    orderNumber: `ZLV2-${orderId}`,
    createdAt: '2026-02-20T10:00:00.000Z',
    executionDate: '2026-03-20',
    location: 'Warszawa, ul. Testowa 1',
    formStage: businessStatus === 'WystawianieFaktury' ? 'WystawianieFaktury' : 'ZbieranieInformacji',
    businessStatus,
    requiresAction: true,
    missingFieldsCount: 0,
    exceptionMode: false,
    awaitingExceptionDecision: false,
    specialistDataComplete: true,
    coordinatorDataComplete: true,
    estimatedAmount: '1200',
    subcontractorAssigned: false,
    crewStatus: null,
    partnerContact: null,
    foremanContact: null,
    warehousemanContact: null,
    warehouseTransportRequired: false,
  }
}

describe('OrdersV2DashboardPage', () => {
  beforeEach(() => {
    listOrdersV2Mock.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  test('specjalista domyslnie widzi wszystkie zlecenia, takze po realizacji', async () => {
    listOrdersV2Mock.mockResolvedValue([
      makeRow('1', 'DoUzupelnienia'),
      makeRow('2', 'WystawianieFaktury'),
    ])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Specjalista" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-specialist-work-inbox')).toBeInTheDocument())
    await waitFor(() => expect(screen.getAllByTestId('orders-v2-specialist-work-inbox-row')).toHaveLength(2))
    expect(screen.getByTestId('orders-v2-specialist-filter-all')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-table')).not.toBeInTheDocument()
  })

  test('dashboard filtruje lokalnie i nie wykonuje ponownego pobrania po kliknieciu taba', async () => {
    listOrdersV2Mock.mockResolvedValue([
      makeRow('1', 'DoUzupelnienia'),
      makeRow('2', 'Zamkniete'),
    ])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Koordynator" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-table')).toBeInTheDocument())
    await waitFor(() => expect(listOrdersV2Mock).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByTestId('orders-v2-filter-closed'))

    await waitFor(() => expect(screen.getAllByTestId('orders-v2-row')).toHaveLength(1))
    expect(listOrdersV2Mock).toHaveBeenCalledTimes(1)
  })

  test('dashboard koordynatora pokazuje operacyjny inbox z blokadami, ekipa i nastepnym krokiem', async () => {
    listOrdersV2Mock.mockResolvedValue([
      {
        ...makeRow('1', 'DoUzupelnienia'),
        specialistDataComplete: false,
        estimatedAmount: '',
      },
      {
        ...makeRow('2', 'WystawianieFaktury'),
        subcontractorAssigned: true,
        crewStatus: 'Completed',
      },
    ])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Koordynator" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-table')).toBeInTheDocument())

    expect(screen.getByText('ordersV2.dashboard.titleCoordinatorInbox')).toBeInTheDocument()
    const table = screen.getByTestId('orders-v2-table')
    expect(within(table).getByText('ordersV2.dashboard.columns.blocker')).toBeInTheDocument()
    expect(within(table).getByText('ordersV2.dashboard.columns.crewSummary')).toBeInTheDocument()
    expect(within(table).getByText('ordersV2.dashboard.columns.nextAction')).toBeInTheDocument()
    expect(screen.queryByText('ordersV2.dashboard.columns.createdAt')).not.toBeInTheDocument()

    const rows = screen.getAllByTestId('orders-v2-row')
    expect(rows[0]).toHaveAttribute('data-primary-status', 'Czeka na dane specjalisty')
    expect(rows[0]).toHaveAttribute('data-blocker', 'Brak danych specjalisty')
    expect(rows[0]).toHaveAttribute('data-next-action', 'Dopilnuj danych specjalisty')
    expect(rows[0]).toHaveTextContent('Czeka na dane specjalisty')
    expect(rows[0]).toHaveTextContent('Brak danych specjalisty')
  })

  test('dashboard koordynatora pokazuje karty na malym ekranie i tabele tylko dla xl', async () => {
    listOrdersV2Mock.mockResolvedValue([
      {
        ...makeRow('1', 'DoUzupelnienia'),
        specialistDataComplete: false,
        estimatedAmount: '',
      },
    ])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Koordynator" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-coordinator-order-cards')).toBeInTheDocument())

    const cardList = screen.getByTestId('orders-v2-coordinator-order-cards')
    expect(cardList).toHaveClass('xl:hidden')
    expect(screen.getByTestId('orders-v2-table-wrapper')).toHaveClass('hidden', 'xl:block')

    const card = screen.getByTestId('orders-v2-coordinator-order-card-1')
    expect(card).toHaveTextContent('ZLV2-1')
    expect(card).toHaveTextContent('2026-03-20')
    expect(card).toHaveTextContent('Czeka na dane specjalisty')
    expect(card).toHaveTextContent('Dopilnuj danych specjalisty')
    expect(card).toHaveTextContent('Model ekipy do decyzji')
    expect(within(card).getByTestId('orders-v2-open-details')).toHaveTextContent('Dopilnuj danych specjalisty')
  })

  test('dashboard koordynatora i specjalisty nie pokazuje kolumny etapu', async () => {
    listOrdersV2Mock.mockResolvedValue([makeRow('1', 'DoUzupelnienia')])

    const { rerender } = render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Koordynator" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-table')).toBeInTheDocument())
    expect(screen.queryByText('ordersV2.dashboard.columns.stage')).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Specjalista" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-specialist-work-inbox')).toBeInTheDocument())
    expect(screen.queryByText('ordersV2.dashboard.columns.stage')).not.toBeInTheDocument()
  })

  test('dashboard podwykonawcy nie pokazuje kolumn priorytet i braki', async () => {
    listOrdersV2Mock.mockResolvedValue([makeRow('1', 'DoUzupelnienia')])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Podwykonawca" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-subcontractor-dashboard')).toBeInTheDocument())
    expect(screen.queryByTestId('orders-v2-column-priority')).not.toBeInTheDocument()
    expect(screen.queryByText('ordersV2.dashboard.columns.missing')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-column-crew-status')).toBeInTheDocument()
  })

  test('inbox specjalisty pokazuje przypisane osoby i stale widoczny CTA', async () => {
    listOrdersV2Mock.mockResolvedValue([
      {
        ...makeRow('1', 'WRealizacji'),
        partnerContact: { fullName: 'Anna Partner', phone: '+48 500 400 300' },
        foremanContact: { fullName: 'Adam Brygadzista', phone: '+48 700 222 555' },
        warehousemanContact: { fullName: 'Jan Magazynier', phone: '+48 700 123 444' },
        warehouseTransportRequired: true,
      },
    ])

    render(
      <MemoryRouter>
        <OrdersV2DashboardPage ordersRole="Specjalista" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('orders-v2-specialist-work-inbox')).toBeInTheDocument())
    const row = screen.getByTestId('orders-v2-specialist-work-inbox-row')
    expect(row).toHaveTextContent('Anna Partner')
    expect(row).toHaveTextContent('Adam Brygadzista')
    expect(row).toHaveTextContent('Jan Magazynier')
    expect(within(row).getByTestId('orders-v2-specialist-open-details')).toBeVisible()
  })
})
