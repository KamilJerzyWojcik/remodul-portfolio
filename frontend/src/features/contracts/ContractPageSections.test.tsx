import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ContractActionBar } from './ContractActionBar'
import { ContractHistoryPanel } from './ContractHistoryPanel'
import { ContractPageHeader } from './ContractPageHeader'
import { ContractRenegotiationModal } from './ContractRenegotiationModal'
import { ContractSummaryPanel } from './ContractSummaryPanel'
import type { ContractDetails } from './contractsApi'
import type { HistoryCard } from './useContractPageModel'

const t = (key: string) => key

function details(overrides: Partial<ContractDetails> = {}): ContractDetails {
  return {
    contractId: 'contract-1',
    partnershipId: 'partnership-1',
    status: 'Active',
    templateDayOfWeek: 1,
    arrivalFrom: '07:00',
    arrivalTo: '08:00',
    leadTimeDays: 7,
    cancellationFreeDays: 3,
    deviationsRequireJustification: true,
    pendingAcceptanceByRole: 'None',
    draftOwnerRole: null,
    hasDraft: false,
    ...overrides,
  }
}

test('header renders contract number and breadcrumbs', () => {
  render(
    <MemoryRouter>
      <ContractPageHeader
        t={t}
        contractNumber="CTR-2026-001"
        contractListBreadcrumbLabel="Lista kontraktow"
        backToContractListPath="/client/partnerships"
      />
    </MemoryRouter>,
  )

  expect(screen.getByTestId('contract-number')).toHaveTextContent('CTR-2026-001')
  expect(screen.getByTestId('contract-breadcrumb-list')).toHaveTextContent('Lista kontraktow')
  expect(screen.getByTestId('contract-breadcrumb-current')).toHaveTextContent('contract.title')
})

test('action bar renders available actions and forwards clicks', () => {
  const onPrimaryAction = vi.fn()
  const onCounterProposal = vi.fn()
  const onRejectRenegotiation = vi.fn()

  render(
    <ContractActionBar
      t={t}
      busy={false}
      primaryAction="accept"
      canAccept
      canRejectRenegotiation
      onPrimaryAction={onPrimaryAction}
      onCounterProposal={onCounterProposal}
      onRejectRenegotiation={onRejectRenegotiation}
    />,
  )

  fireEvent.click(screen.getByTestId('contract-primary-action'))
  fireEvent.click(screen.getByTestId('contract-counter-proposal'))
  fireEvent.click(screen.getByTestId('contract-reject-renegotiation'))

  expect(screen.getByTestId('contract-primary-action')).toHaveTextContent('contract.actions.accept')
  expect(onPrimaryAction).toHaveBeenCalledTimes(1)
  expect(onCounterProposal).toHaveBeenCalledTimes(1)
  expect(onRejectRenegotiation).toHaveBeenCalledTimes(1)
})

test('summary panel renders renegotiated fields, error and close action', () => {
  const onCloseContract = vi.fn()

  render(
    <ContractSummaryPanel
      t={t}
      contract={details({ draftOwnerRole: 'Contractor', hasDraft: true, draftLeadTimeDays: 10 })}
      pendingLabel="contract.pending.label"
      pendingValue="PendingContractor"
      pendingText="Do akceptacji"
      templateValue="Poniedzialek"
      isTemplateRenegotiated
      isArrivalRenegotiated={false}
      isLeadTimeRenegotiated
      actionError="BLAD"
      canClose
      busy={false}
      onCloseContract={onCloseContract}
    />,
  )

  expect(screen.getByTestId('contract-status')).toHaveTextContent('contract.status.active')
  expect(screen.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'true')
  expect(screen.getByTestId('contract-error')).toHaveTextContent('BLAD')
  fireEvent.click(screen.getByTestId('contract-close'))
  expect(onCloseContract).toHaveBeenCalledTimes(1)
})

test('history panel renders rows and toggles expanded history', () => {
  const onToggleShowAll = vi.fn()
  const fieldChangedEntry = {
    entryId: 'h1',
    occurredAt: '2026-02-11T09:00:00Z',
    entryType: 'FieldChanged',
    actorRole: 'Client' as const,
    field: 'TemplateDayOfWeek',
    oldValue: '1',
    newValue: '3',
  }
  const historyCards: HistoryCard[] = [
    {
      key: 'card-1',
      occurredAt: '2026-02-11T09:00:00Z',
      actorRole: 'Client',
      entryType: 'FieldChanged',
      entries: [fieldChangedEntry],
      primaryEntry: fieldChangedEntry,
    },
  ]

  render(
    <ContractHistoryPanel
      t={t}
      language="pl"
      visibleHistory={historyCards}
      groupedHistoryCount={12}
      hiddenHistoryCount={2}
      showAllHistory={false}
      onToggleShowAll={onToggleShowAll}
    />,
  )

  expect(screen.getByTestId('contract-history-row')).toHaveTextContent('contract.fields.templateDay: days.monday -> days.wednesday')
  fireEvent.click(screen.getByTestId('contract-history-toggle'))
  expect(onToggleShowAll).toHaveBeenCalledTimes(1)
})

test('renegotiation modal renders form and forwards cancel and submit', async () => {
  const onClose = vi.fn()
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const setTemplateDayOfWeekInput = vi.fn()
  const setArrivalFromInput = vi.fn()
  const setArrivalToInput = vi.fn()
  const setLeadTimeDaysInput = vi.fn()

  render(
    <ContractRenegotiationModal
      t={t}
      open
      contract={details()}
      busy={false}
      templateDayOfWeekInput="1"
      arrivalFromInput="07:00"
      arrivalToInput="08:00"
      leadTimeDaysInput="7"
      setTemplateDayOfWeekInput={setTemplateDayOfWeekInput}
      setArrivalFromInput={setArrivalFromInput}
      setArrivalToInput={setArrivalToInput}
      setLeadTimeDaysInput={setLeadTimeDaysInput}
      onClose={onClose}
      onSubmit={onSubmit}
    />,
  )

  expect(screen.getByTestId('contract-renegotiate-modal')).toBeInTheDocument()
  fireEvent.change(screen.getByTestId('contract-renegotiate-templateDayOfWeek'), { target: { value: '3' } })
  fireEvent.change(screen.getByTestId('contract-renegotiate-arrivalFrom'), { target: { value: '09:00' } })
  fireEvent.change(screen.getByTestId('contract-renegotiate-arrivalTo'), { target: { value: '10:00' } })
  fireEvent.change(screen.getByTestId('contract-renegotiate-leadTimeDays'), { target: { value: '10' } })
  fireEvent.click(screen.getByTestId('contract-renegotiate-modal-cancel'))
  fireEvent.submit(screen.getByTestId('contract-renegotiate-modal-form'))

  expect(setTemplateDayOfWeekInput).toHaveBeenCalled()
  expect(setArrivalFromInput).toHaveBeenCalled()
  expect(setArrivalToInput).toHaveBeenCalled()
  expect(setLeadTimeDaysInput).toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})
