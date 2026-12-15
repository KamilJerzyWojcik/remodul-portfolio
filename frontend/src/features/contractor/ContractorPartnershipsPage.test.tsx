import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ContractorPartnershipsPage } from './ContractorPartnershipsPage'
import * as contractorPartnershipsApi from './contractorPartnershipsApi'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Contractor',
      accountId: 'contractor-1',
      companyName: 'Wykonawca XYZ',
    },
  }),
}))

vi.mock('./contractorPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

function RouteLocation() {
  const location = useLocation()
  return <div data-testid="route-location">{location.pathname}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/contractor/partnerships']}>
      <RouteLocation />
      <Routes>
        <Route path="/contractor/partnerships" element={<ContractorPartnershipsPage />} />
        <Route path="/contractor/contracts/:contractId" element={<div data-testid="contract-route" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

test('gdy brak kontraktu pokazuje informację bez akcji Dodaj', async () => {
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      clientAccountId: 'client-1',
      clientCompanyName: 'Klient ABC',
      isArchived: false,
      contract: null,
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractMissing'],
    },
  ])

  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-partnership-row')).toBeInTheDocument())
  expect(screen.getByTestId('contractor-no-contract-info')).toBeInTheDocument()
  expect(screen.queryByTestId('client-create-contract')).not.toBeInTheDocument()
})

test('gdy kontrakt istnieje pokazuje Otwórz i przechodzi do detalu', async () => {
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      clientAccountId: 'client-1',
      clientCompanyName: 'Klient ABC',
      isArchived: false,
      contract: {
        contractId: 'contract-1',
        status: 'Waiting',
        pendingAcceptanceByRole: 'Contractor',
      },
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractNegotiation'],
    },
  ])

  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-partnership-row')).toBeInTheDocument())
  fireEvent.click(screen.getByTestId('contractor-open-contract'))

  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/contractor/contracts/contract-1'))
})

test('gdy brak partnerstw pokazuje pusty stan', async () => {
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([])

  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-partnerships-table')).toBeInTheDocument())
  expect(screen.getByText('contractor.partnerships.table.empty')).toBeInTheDocument()
})
