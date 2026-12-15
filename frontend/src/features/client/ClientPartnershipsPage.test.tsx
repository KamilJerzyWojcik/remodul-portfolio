import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ClientPartnershipsPage } from './ClientPartnershipsPage'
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
  createDemolitionContract: vi.fn(),
}))

function RouteLocation() {
  const location = useLocation()
  return <div data-testid="route-location">{location.pathname}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/client/partnerships']}>
      <RouteLocation />
      <Routes>
        <Route path="/client/partnerships" element={<ClientPartnershipsPage />} />
        <Route path="/client/contracts/:contractId" element={<div data-testid="contract-route" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

test('gdy brak kontraktu pokazuje akcję Dodaj', async () => {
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

  await waitFor(() => expect(screen.getByTestId('client-partnership-row')).toBeInTheDocument())
  expect(screen.getByTestId('client-create-contract')).toBeInTheDocument()
  expect(screen.queryByTestId('client-open-contract')).not.toBeInTheDocument()
})

test('gdy kontrakt istnieje i nie jest zamknięty pokazuje akcję Otwórz', async () => {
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

  renderPage()

  await waitFor(() => expect(screen.getByTestId('client-partnership-row')).toBeInTheDocument())
  expect(screen.getByTestId('client-open-contract')).toBeInTheDocument()
  expect(screen.queryByTestId('client-create-contract')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('client-open-contract'))
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/client/contracts/contract-1'))
})

test('gdy kontrakt jest zamknięty kliknięcie Dodaj tworzy draft z domyślnymi wartościami', async () => {
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      contractorAccountId: 'contractor-1',
      contractorCompanyName: 'Wykonawca XYZ',
      isArchived: false,
      contract: {
        contractId: 'contract-1',
        status: 'Closed',
        pendingAcceptanceByRole: 'None',
      },
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractClosed'],
    },
  ])
  vi.mocked(clientPartnershipsApi.createDemolitionContract).mockResolvedValue({
    contractId: 'contract-2',
    status: 'Draft',
    pendingAcceptanceByRole: 'None',
  })

  renderPage()

  await waitFor(() => expect(screen.getByTestId('client-partnership-row')).toBeInTheDocument())
  fireEvent.click(screen.getByTestId('client-create-contract'))

  await waitFor(() =>
    expect(clientPartnershipsApi.createDemolitionContract).toHaveBeenCalledWith('partnership-1', {
      templateDayOfWeek: 1,
      arrivalFrom: '07:00',
      arrivalTo: '08:00',
      leadTimeDays: 7,
    }),
  )
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/client/contracts/contract-2'))
})
