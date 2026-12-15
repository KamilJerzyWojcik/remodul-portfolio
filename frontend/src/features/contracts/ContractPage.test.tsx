import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ContractPage } from './ContractPage'
import * as contractsApi from './contractsApi'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'
import * as contractorPartnershipsApi from '../contractor/contractorPartnershipsApi'

let sessionRole: 'Client' | 'Contractor' = 'Client'

vi.mock('../../i18n/I18nProvider', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ session: { role: sessionRole } }) }))
vi.mock('./contractsApi', () => ({
  getContract: vi.fn(), getContractHistory: vi.fn(), acceptContract: vi.fn(), sendContract: vi.fn(), requestRenegotiation: vi.fn(), closeContract: vi.fn(), rejectContractRenegotiation: vi.fn(),
}))
vi.mock('../client/clientPartnershipsApi', () => ({ listPartnerships: vi.fn() }))
vi.mock('../contractor/contractorPartnershipsApi', () => ({ listPartnerships: vi.fn() }))

function details(overrides: Record<string, unknown> = {}) {
  return { contractId: 'contract-1', partnershipId: 'partnership-1', status: 'Active', templateDayOfWeek: 1, arrivalFrom: '07:00', arrivalTo: '08:00', leadTimeDays: 7, cancellationFreeDays: 3, deviationsRequireJustification: true, pendingAcceptanceByRole: 'None', draftOwnerRole: null, hasDraft: false, ...overrides }
}

function renderPage(path = '/client/contracts/contract-1') {
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/client/contracts/:contractId" element={<ContractPage />} /><Route path="/contractor/contracts/:contractId" element={<ContractPage />} /></Routes></MemoryRouter>)
}

beforeEach(() => {
  sessionRole = 'Client'
  vi.clearAllMocks()
  vi.mocked(contractsApi.getContract).mockResolvedValue(details() as never)
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([] as never)
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([{ partnershipId: 'partnership-1', contractorCompanyName: 'Example' }] as never)
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([{ partnershipId: 'partnership-1', clientCompanyName: 'Example' }] as never)
})

test('w waiting pokazuje akcje: akceptacja, odrzucenie renegocjacji i kontrpropozycja', async () => {
  sessionRole = 'Contractor'
  vi.mocked(contractsApi.getContract).mockResolvedValue(details({ status: 'Waiting', pendingAcceptanceByRole: 'Contractor' }) as never)
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([{ entryId: 'h1', occurredAt: '2026-02-10T10:00:00Z', entryType: 'ContractAccepted', actorRole: 'Client', field: null, oldValue: null, newValue: null }] as never)
  renderPage('/contractor/contracts/contract-1')
  await waitFor(() => expect(screen.getByTestId('contract-primary-action')).toBeInTheDocument())
  expect(screen.getByTestId('contract-primary-action')).toHaveTextContent('contract.actions.accept')
  expect(screen.getByTestId('contract-reject-renegotiation')).toBeInTheDocument()
  expect(screen.getByTestId('contract-counter-proposal')).toBeInTheDocument()
  expect(screen.getByTestId('contract-counter-proposal')).toHaveClass('bg-primary')
})

test('klik odrzucenia renegocjacji wywoluje endpoint', async () => {
  sessionRole = 'Contractor'
  vi.mocked(contractsApi.getContract).mockResolvedValue(details({ status: 'Waiting', pendingAcceptanceByRole: 'Contractor' }) as never)
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([{ entryId: 'h1', occurredAt: '2026-02-10T10:00:00Z', entryType: 'ContractAccepted', actorRole: 'Client', field: null, oldValue: null, newValue: null }] as never)
  renderPage('/contractor/contracts/contract-1')
  await waitFor(() => expect(screen.getByTestId('contract-reject-renegotiation')).toBeInTheDocument())
  fireEvent.click(screen.getByTestId('contract-reject-renegotiation'))
  await waitFor(() => expect(contractsApi.rejectContractRenegotiation).toHaveBeenCalledWith('contract-1'))
})

test('pokazuje oznaczenia renegocjowanych pol na detalach kontraktu', async () => {
  vi.mocked(contractsApi.getContract).mockResolvedValue(details({ status: 'Active', hasDraft: true, draftOwnerRole: 'Contractor', draftTemplateDayOfWeek: 3, draftArrivalFrom: '09:00', draftArrivalTo: '10:30', draftLeadTimeDays: 10 }) as never)
  renderPage()
  await waitFor(() => expect(screen.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'true'))
  expect(screen.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-arrival-window')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'true')
})

test('w waiting oznacza pola z ostatniej wyslanej renegocjacji', async () => {
  sessionRole = 'Contractor'
  vi.mocked(contractsApi.getContract).mockResolvedValue(details({
    status: 'Waiting',
    pendingAcceptanceByRole: 'Contractor',
    templateDayOfWeek: 1,
    arrivalFrom: '09:00',
    arrivalTo: '10:00',
    leadTimeDays: 10,
    hasDraft: false,
  }) as never)
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([
    { entryId: 'h3', occurredAt: '2026-02-11T09:00:00Z', entryType: 'FieldChanged', actorRole: 'Client', field: 'ArrivalFrom', oldValue: '07:00', newValue: '09:00' },
    { entryId: 'h2', occurredAt: '2026-02-11T09:00:00Z', entryType: 'FieldChanged', actorRole: 'Client', field: 'LeadTimeDays', oldValue: '7', newValue: '10' },
    { entryId: 'h1', occurredAt: '2026-02-10T10:00:00Z', entryType: 'ContractAccepted', actorRole: 'Contractor', field: null, oldValue: null, newValue: null },
  ] as never)

  renderPage('/contractor/contracts/contract-1')
  await waitFor(() => expect(screen.getByTestId('contract-lead-time')).toBeInTheDocument())

  expect(screen.getByTestId('contract-arrival-window')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'false')
})

test('log zmian grupuje wiele zmian FieldChanged z jednego wyslania w jedna karte', async () => {
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([
    {
      entryId: 'h2',
      occurredAt: '2026-02-11T09:00:00Z',
      entryType: 'FieldChanged',
      actorRole: 'Client',
      field: 'TemplateDayOfWeek',
      oldValue: '1',
      newValue: '3',
    },
    {
      entryId: 'h3',
      occurredAt: '2026-02-11T09:00:00Z',
      entryType: 'FieldChanged',
      actorRole: 'Client',
      field: 'LeadTimeDays',
      oldValue: '7',
      newValue: '10',
    },
    {
      entryId: 'h1',
      occurredAt: '2026-02-10T10:00:00Z',
      entryType: 'ContractAccepted',
      actorRole: 'Contractor',
      field: null,
      oldValue: null,
      newValue: null,
    },
  ] as never)

  renderPage('/contractor/contracts/contract-1')
  await waitFor(() => expect(screen.getAllByTestId('contract-history-row')).toHaveLength(2))
  expect(document.querySelectorAll('[data-testid="contract-history-row"][data-entry-type="FieldChanged"]')).toHaveLength(1)
  expect(screen.getByText('contract.fields.templateDay: days.monday -> days.wednesday')).toBeInTheDocument()
  expect(screen.getByText('contract.fields.leadTime: 7 -> 10')).toBeInTheDocument()
})

test('log zmian mapuje numery dnia tygodnia na nazwy i pokazuje badge typu renegocjacja', async () => {
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue([
    {
      entryId: 'h1',
      occurredAt: '2026-02-11T09:00:00Z',
      entryType: 'FieldChanged',
      actorRole: 'Client',
      field: 'TemplateDayOfWeek',
      oldValue: '3',
      newValue: '4',
    },
  ] as never)

  renderPage('/contractor/contracts/contract-1')
  await waitFor(() => expect(screen.getByTestId('contract-history-row')).toBeInTheDocument())
  expect(screen.getByTestId('contract-history-row')).toHaveTextContent('days.wednesday -> days.thursday')
  expect(screen.getByTestId('contract-history-row')).not.toHaveTextContent('3 -> 4')
  expect(screen.getByTestId('contract-history-type-badge')).toHaveTextContent('contract.history.types.renegotiation')
})

test('log zmian renderuje male karty i domyslnie pokazuje 10', async () => {
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue(Array.from(
    { length: 12 },
    (_, i) => ({ entryId: `h${i}`, occurredAt: `2026-02-10T10:${String(i).padStart(2, '0')}:00Z`, entryType: 'FieldChanged', actorRole: 'Client', field: 'LeadTimeDays', oldValue: '7', newValue: String(8 + i) }),
  ) as never)
  renderPage()
  await waitFor(() => expect(screen.getAllByTestId('contract-history-row')).toHaveLength(10))
  fireEvent.click(screen.getByTestId('contract-history-toggle'))
  await waitFor(() => expect(screen.getAllByTestId('contract-history-row')).toHaveLength(12))
})

test('fallback statusu kontraktu wyswietla surowa wartosc gdy mapowanie nie istnieje', async () => {
  vi.mocked(contractsApi.getContract).mockResolvedValue(details({ status: 'CustomStatus' }) as never)

  renderPage()
  await waitFor(() => expect(screen.getByTestId('contract-status')).toBeInTheDocument())
  expect(screen.getByTestId('contract-status')).toHaveTextContent('CustomStatus')
})
