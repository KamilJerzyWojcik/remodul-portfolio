import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ClientDashboardPage } from './ClientDashboardPage'
import * as clientPartnershipsApi from './clientPartnershipsApi'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Client',
      accountId: 'client-1',
      companyName: 'Klient ABC',
    },
  }),
  isApiError: () => false,
}))

vi.mock('./clientPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

vi.mock('../dashboard/DashboardEventsPanel', () => ({
  DashboardEventsPanel: () => <div data-testid="dashboard-events" />,
}))

function RouteLocation() {
  const location = useLocation()
  return <div data-testid="route-location">{location.pathname}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/client']}>
      <RouteLocation />
      <Routes>
        <Route path="/client" element={<ClientDashboardPage />} />
        <Route path="/orders-v2/specialist/new" element={<div data-testid="orders-v2-specialist-new-route" />} />
        <Route path="/client/partnerships" element={<div data-testid="client-partnerships-route" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      contractorAccountId: 'contractor-1',
      contractorCompanyName: 'Wykonawca XYZ',
      isArchived: false,
      contract: {
        contractId: 'contract-1',
        status: 'Active',
        pendingAcceptanceByRole: 'None',
      },
      orderCreationAllowed: true,
      orderCreationBlockReasons: [],
    },
  ])
})

test('gdy klient ma aktywny kontrakt widzi CTA Dodaj zlecenie', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('client-page')).toBeInTheDocument())
  expect(screen.getByTestId('dashboard-events')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('client-create-order')).toBeInTheDocument())
  expect(screen.queryByTestId('client-add-contract')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('client-create-order'))
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/orders-v2/specialist/new'))
})

test('gdy klient nie ma aktywnego kontraktu widzi CTA Dodaj kontrakt', async () => {
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      contractorAccountId: 'contractor-1',
      contractorCompanyName: 'Wykonawca XYZ',
      isArchived: false,
      contract: null,
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractMissing'],
    },
  ])

  renderPage()

  await waitFor(() => expect(screen.getByTestId('client-page')).toBeInTheDocument())
  expect(screen.getByTestId('dashboard-events')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('client-add-contract')).toBeInTheDocument())
  expect(screen.queryByTestId('client-create-order')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('client-add-contract'))
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/client/partnerships'))
})
