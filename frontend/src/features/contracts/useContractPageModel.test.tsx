import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import type { ContractDetails, ContractHistoryEntry } from './contractsApi'
import { useContractPageModel } from './useContractPageModel'
import * as contractsApi from './contractsApi'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'
import * as contractorPartnershipsApi from '../contractor/contractorPartnershipsApi'

vi.mock('./contractsApi', () => ({
  getContract: vi.fn(),
  getContractHistory: vi.fn(),
  acceptContract: vi.fn(),
  sendContract: vi.fn(),
  requestRenegotiation: vi.fn(),
  closeContract: vi.fn(),
  rejectContractRenegotiation: vi.fn(),
}))

vi.mock('../client/clientPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

vi.mock('../contractor/contractorPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
}))

const t = (key: string) => key

function createContract(overrides: Partial<ContractDetails> = {}): ContractDetails {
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

function createHistoryEntry(overrides: Partial<ContractHistoryEntry> = {}): ContractHistoryEntry {
  return {
    entryId: 'entry-1',
    occurredAt: '2026-03-17T10:00:00Z',
    entryType: 'FieldChanged',
    actorRole: 'Client',
    field: 'LeadTimeDays',
    oldValue: '7',
    newValue: '10',
    ...overrides,
  }
}

function setupHook({
  contract = createContract(),
  history = [] as ContractHistoryEntry[],
  role = 'Client',
  sessionRole = role,
}: {
  contract?: ContractDetails
  history?: ContractHistoryEntry[]
  role?: string
  sessionRole?: string
} = {}) {
  vi.mocked(contractsApi.getContract).mockResolvedValue(contract)
  vi.mocked(contractsApi.getContractHistory).mockResolvedValue(history)
  vi.mocked(clientPartnershipsApi.listPartnerships).mockResolvedValue([
    { partnershipId: 'partnership-1', contractorCompanyName: 'Example' },
  ] as never)
  vi.mocked(contractorPartnershipsApi.listPartnerships).mockResolvedValue([
    { partnershipId: 'partnership-1', clientCompanyName: 'Example' },
  ] as never)

  return renderHook(() =>
    useContractPageModel({
      contractId: 'contract-1',      role,
      sessionRole,
      t,
    }),
  )
}

describe('useContractPageModel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('derives send, accept and renegotiation actions from contract state and session role', async () => {
    const draft = setupHook({
      contract: createContract({ status: 'Draft', hasDraft: true, draftOwnerRole: 'Client' }),
      role: 'Client',
      sessionRole: 'Client',
    })
    await waitFor(() => expect(draft.result.current.contract?.contractId).toBe('contract-1'))
    expect(draft.result.current.primaryAction).toBe('send')
    expect(draft.result.current.canAccept).toBe(false)

    const waiting = setupHook({
      contract: createContract({ status: 'Waiting', pendingAcceptanceByRole: 'Contractor' }),
      history: [createHistoryEntry({ entryType: 'ContractAccepted', field: null, oldValue: null, newValue: null })],
      role: 'Contractor',
      sessionRole: 'Contractor',
    })
    await waitFor(() => expect(waiting.result.current.contract?.status).toBe('Waiting'))
    expect(waiting.result.current.primaryAction).toBe('accept')
    expect(waiting.result.current.canAccept).toBe(true)
    expect(waiting.result.current.canRejectRenegotiation).toBe(true)

    const active = setupHook({
      contract: createContract({ status: 'Active' }),
      role: 'Contractor',
      sessionRole: 'Contractor',
    })
    await waitFor(() => expect(active.result.current.contract?.status).toBe('Active'))
    expect(active.result.current.primaryAction).toBe('renegotiate')
  })

  it('groups and sorts field change history cards by mutation timestamp', async () => {
    const history = [
      createHistoryEntry({
        entryId: 'lead-time',
        occurredAt: '2026-03-17T10:00:00Z',
        field: 'LeadTimeDays',
      }),
      createHistoryEntry({
        entryId: 'arrival-to',
        occurredAt: '2026-03-17T10:00:00Z',
        field: 'ArrivalTo',
      }),
      createHistoryEntry({
        entryId: 'template-day',
        occurredAt: '2026-03-17T10:00:00Z',
        field: 'TemplateDayOfWeek',
      }),
      createHistoryEntry({
        entryId: 'accepted',
        occurredAt: '2026-03-16T09:00:00Z',
        entryType: 'ContractAccepted',
        field: null,
        oldValue: null,
        newValue: null,
      }),
    ]

    const { result } = setupHook({ history })

    await waitFor(() => expect(result.current.groupedHistory).toHaveLength(2))

    expect(result.current.groupedHistory[0]?.entryType).toBe('FieldChanged')
    expect(result.current.groupedHistory[0]?.entries.map((entry) => entry.field)).toEqual([
      'TemplateDayOfWeek',
      'ArrivalTo',
      'LeadTimeDays',
    ])
    expect(result.current.groupedHistory[1]?.entryType).toBe('ContractAccepted')
  })

  it('falls back to default breadcrumb label when partnership name lookup fails', async () => {
    vi.mocked(contractorPartnershipsApi.listPartnerships).mockRejectedValue(new Error('network'))
    const { result } = setupHook({
      role: 'Contractor',
      sessionRole: 'Contractor',
    })

    await waitFor(() => expect(result.current.contractListBreadcrumbLabel).toBe('contractor.partnerships.title'))
  })

  it('validates renegotiation input before calling API', async () => {
    const { result } = setupHook()
    await waitFor(() => expect(result.current.contract?.status).toBe('Active'))

    act(() => {
      result.current.openCounterProposal()
      result.current.setTemplateDayOfWeekInput('0')
    })

    await act(async () => {
      await result.current.submitRenegotiation()
    })

    expect(contractsApi.requestRenegotiation).not.toHaveBeenCalled()
    expect(result.current.actionError).toBe('contract.errors.invalidTemplateDay')
  })

  it('maps renegotiation API conflicts to contract error copy', async () => {
    vi.mocked(contractsApi.requestRenegotiation).mockRejectedValue(
      new ApiError('invalid', 409, 'CONTRACT_STATUS_INVALID'),
    )

    const { result } = setupHook()
    await waitFor(() => expect(result.current.contract?.status).toBe('Active'))

    act(() => {
      result.current.openCounterProposal()
      result.current.setTemplateDayOfWeekInput('3')
      result.current.setArrivalFromInput('09:00')
      result.current.setArrivalToInput('10:00')
      result.current.setLeadTimeDaysInput('10')
    })

    await act(async () => {
      await result.current.submitRenegotiation()
    })

    expect(contractsApi.requestRenegotiation).toHaveBeenCalledWith('contract-1', {
      templateDayOfWeek: 3,
      arrivalFrom: '09:00',
      arrivalTo: '10:00',
      leadTimeDays: 10,
    })
    expect(result.current.actionError).toBe('contract.errors.statusInvalid')
  })
})
