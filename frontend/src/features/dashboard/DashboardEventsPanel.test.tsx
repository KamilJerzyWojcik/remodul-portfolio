import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { DashboardEventsPanel } from './DashboardEventsPanel'
import * as dashboardApi from './dashboardApi'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'
import * as contractorPartnershipsApi from '../contractor/contractorPartnershipsApi'

let sessionRole: 'Client' | 'Contractor' = 'Client'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    language: 'pl',
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: sessionRole,
    },
  }),
}))

vi.mock('./dashboardApi', () => ({
  listDashboardEvents: vi.fn(),
}))

vi.mock('../client/clientPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

vi.mock('../contractor/contractorPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

function RouteLocation() {
  const location = useLocation()
  return <div data-testid="route-location">{`${location.pathname}${location.hash}`}</div>
}

function renderPanel(path = '/client') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <RouteLocation />
      <Routes>
        <Route path="/client" element={<DashboardEventsPanel />} />
        <Route path="/contractor" element={<DashboardEventsPanel />} />
        <Route path="/client/contracts/:contractId" element={<div data-testid="contract-route" />} />
        <Route path="/contractor/contracts/:contractId" element={<div data-testid="contractor-contract-route" />} />
        <Route path="*" element={<div data-testid="route-fallback" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  sessionRole = 'Client'
  vi.clearAllMocks()
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([] as never)
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([] as never)
})

test('renderuje jeden wpis kontraktu do akceptacji i CTA otwiera detal', async () => {
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      contractorAccountId: 'contractor-1',
      contractorCompanyName: 'Wykonawca XYZ',
      isArchived: false,
      contract: {
        contractId: 'contract-1',
        status: 'Waiting',
        pendingAcceptanceByRole: 'Client',
      },
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractNegotiation'],
    },
  ] as never)

  vi.mocked(dashboardApi.listDashboardEvents).mockResolvedValue([
    {
      eventId: 'evt-old',
      occurredAt: '2026-02-10T11:00:00Z',
      eventType: 'ContractNeedsAcceptance',
      payloadJson: JSON.stringify({
        ContractId: 'contract-1',
        PartnershipId: 'partnership-1',
        RequestedByRole: 'Contractor',
      }),
    },
    {
      eventId: 'evt-1',
      occurredAt: '2026-02-10T12:00:00Z',
      eventType: 'ContractNeedsAcceptance',
      payloadJson: JSON.stringify({
        ContractId: 'contract-1',
        PartnershipId: 'partnership-1',
        RequestedByRole: 'Contractor',
      }),
    },
  ])

  renderPanel()

  await waitFor(() => expect(screen.getByTestId('dashboard-events')).toBeInTheDocument())
  expect(screen.getByText('dashboard.events.title')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('dashboard-event-row')).toBeInTheDocument())
  expect(screen.getAllByTestId('dashboard-event-row')).toHaveLength(1)
  expect(screen.getByTestId('dashboard-event-row')).toHaveAttribute('data-row-kind', 'contract')
  expect(screen.getByTestId('dashboard-event-row')).toHaveAttribute('data-contract-id', 'contract-1')
  expect(screen.getByTestId('dashboard-event-row')).toHaveTextContent('Wykonawca XYZ')
  expect(screen.getByTestId('dashboard-event-open-contract')).toHaveTextContent('dashboard.events.actions.confirmContract')

  fireEvent.click(screen.getByTestId('dashboard-event-open-contract'))
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/client/contracts/contract-1'))
})

test('renegocjacja kontraktu ma dedykowany label CTA i routing do detalu', async () => {
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    {
      partnershipId: 'partnership-1',
      contractorAccountId: 'contractor-1',
      contractorCompanyName: 'Wykonawca XYZ',
      isArchived: false,
      contract: {
        contractId: 'contract-1',
        status: 'Waiting',
        pendingAcceptanceByRole: 'Client',
      },
      orderCreationAllowed: false,
      orderCreationBlockReasons: ['contractNegotiation'],
    },
  ] as never)

  vi.mocked(dashboardApi.listDashboardEvents).mockResolvedValue([
    {
      eventId: 'evt-old',
      occurredAt: '2026-02-10T11:00:00Z',
      eventType: 'ContractNeedsAcceptance',
      payloadJson: JSON.stringify({
        ContractId: 'contract-1',
        PartnershipId: 'partnership-1',
        RequestedByRole: 'Client',
      }),
    },
    {
      eventId: 'evt-1',
      occurredAt: '2026-02-10T12:00:00Z',
      eventType: 'ContractRenegotiationRequested',
      payloadJson: JSON.stringify({
        ContractId: 'contract-1',
        PartnershipId: 'partnership-1',
        RequestedByRole: 'Contractor',
      }),
    },
  ])

  renderPanel()

  await waitFor(() => expect(screen.getByTestId('dashboard-event-row')).toBeInTheDocument())
  expect(screen.getByTestId('dashboard-event-row')).toHaveAttribute('data-row-kind', 'contract')
  expect(screen.getByTestId('dashboard-event-open-contract')).toHaveTextContent('dashboard.events.actions.acceptNewTerms')

  fireEvent.click(screen.getByTestId('dashboard-event-open-contract'))
  await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/client/contracts/contract-1'))
})

test('sekcja nie renderuje sie, gdy kontrakt jest aktywny/potwierdzony', async () => {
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
  ] as never)

  vi.mocked(dashboardApi.listDashboardEvents).mockResolvedValue([
    {
      eventId: 'evt-1',
      occurredAt: '2026-02-10T12:00:00Z',
      eventType: 'ContractNeedsAcceptance',
      payloadJson: JSON.stringify({
        ContractId: 'contract-1',
      }),
    },
  ])

  renderPanel()

  await waitFor(() => expect(screen.queryByTestId('dashboard-events')).not.toBeInTheDocument())
})
