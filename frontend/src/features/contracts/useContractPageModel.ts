import { useCallback, useMemo, useState } from 'react'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { isApiError } from '../auth/authErrors'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'
import * as contractorPartnershipsApi from '../contractor/contractorPartnershipsApi'
import type { CompanyRole } from '../navigation/returnPaths'
import { contractListPath, isCompanyRole } from '../navigation/returnPaths'
import type { ContractDetails, ContractHistoryEntry } from './contractsApi'
import * as contractsApi from './contractsApi'
import { contractRoleLabelKey, dayNameKey } from './contractsMappings'

export type PrimaryAction = 'send' | 'accept' | 'renegotiate'
export type HistoryCard = {
  key: string
  occurredAt: string
  actorRole: string
  entryType: string
  entries: ContractHistoryEntry[]
  primaryEntry: ContractHistoryEntry
}

type UseContractPageModelArgs = {
  contractId: string | undefined
  role: string | undefined
  sessionRole: string | undefined
  t: (key: string) => string
}

type RenegotiationInput = {
  templateDayOfWeek: number
  arrivalFrom: string
  arrivalTo: string
  leadTimeDays: number
}

function historyFieldSortRank(field: string | null | undefined): number {
  if (field === 'TemplateDayOfWeek') return 1
  if (field === 'ArrivalFrom') return 2
  if (field === 'ArrivalTo') return 3
  if (field === 'LeadTimeDays') return 4
  return 99
}

function shortContractNumber(contractId: string): string {
  const shortValue = contractId.replace(/[^a-fA-F0-9]/g, '').slice(0, 8).toUpperCase()
  if (!shortValue) return contractId
  return `KON-${shortValue}`
}

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const hours = Number.parseInt(match[1], 10)
  const minutes = Number.parseInt(match[2], 10)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

function resolveCompanyRole(role: string | undefined): CompanyRole | null {
  return isCompanyRole(role) ? role : null
}

export function useContractPageModel({
  contractId,
  role,
  sessionRole,
  t,
}: UseContractPageModelArgs) {
  const normalizedContractId = contractId ?? ''
  const companyRole = resolveCompanyRole(role)
  const backToContractListPath = companyRole ? contractListPath(companyRole) : '/'

  const [contract, setContract] = useState<ContractDetails | null>(null)
  const [history, setHistory] = useState<ContractHistoryEntry[] | null>(null)
  const [partnershipCompanyName, setPartnershipCompanyName] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showAllHistory, setShowAllHistory] = useState(false)

  const [showRenegotiateModal, setShowRenegotiateModal] = useState(false)
  const [templateDayOfWeekInput, setTemplateDayOfWeekInput] = useState('')
  const [arrivalFromInput, setArrivalFromInput] = useState('')
  const [arrivalToInput, setArrivalToInput] = useState('')
  const [leadTimeDaysInput, setLeadTimeDaysInput] = useState('')

  const syncRenegotiationForm = useCallback((nextContract: ContractDetails) => {
    setTemplateDayOfWeekInput(String(nextContract.templateDayOfWeek))
    setArrivalFromInput(nextContract.arrivalFrom)
    setArrivalToInput(nextContract.arrivalTo)
    setLeadTimeDaysInput(String(nextContract.leadTimeDays))
  }, [])

  const resolvePartnershipCompanyName = useCallback(async (nextContract: ContractDetails): Promise<string | null> => {
    if (!role) return null

    try {
      if (role === 'Client') {
        const items = await clientPartnershipsApi.listPartnerships()
        const found = items.find((item) => item.partnershipId === nextContract.partnershipId)
        return found?.contractorCompanyName ?? null
      }

      if (role === 'Contractor') {
        const items = await contractorPartnershipsApi.listPartnerships()
        const found = items.find((item) => item.partnershipId === nextContract.partnershipId)
        return found?.clientCompanyName ?? null
      }
    } catch {
      return null
    }

    return null
  }, [role])

  const refresh = useCallback(async () => {
    if (!normalizedContractId) return

    const [nextContract, nextHistory] = await Promise.all([
      contractsApi.getContract(normalizedContractId),
      contractsApi.getContractHistory(normalizedContractId),
    ])

    setContract(nextContract)
    setHistory(nextHistory)
    syncRenegotiationForm(nextContract)
    const companyName = await resolvePartnershipCompanyName(nextContract)
    setPartnershipCompanyName(companyName)
  }, [normalizedContractId, resolvePartnershipCompanyName, syncRenegotiationForm])

  useAbortableEffect((signal) => {
    if (!normalizedContractId) return

    ;(async () => {
      try {
        const [nextContract, nextHistory] = await Promise.all([
          contractsApi.getContract(normalizedContractId),
          contractsApi.getContractHistory(normalizedContractId),
        ])
        if (signal.aborted) return

        setContract(nextContract)
        setHistory(nextHistory)
        syncRenegotiationForm(nextContract)

        const companyName = await resolvePartnershipCompanyName(nextContract)
        if (!signal.aborted) setPartnershipCompanyName(companyName)
      } catch {
        if (signal.aborted) return
        setContract(null)
        setHistory([])
        setPartnershipCompanyName(null)
      }
    })()
  }, [normalizedContractId, resolvePartnershipCompanyName, syncRenegotiationForm])

  const isWaitingLikeStatus = contract?.status === 'Waiting' || contract?.status === 'Negotiation'
  const canAccept = !!contract && isWaitingLikeStatus && contract.pendingAcceptanceByRole === (sessionRole ?? 'None')
  const canSendDraft = !!contract && contract.status === 'Draft' && contract.hasDraft && contract.draftOwnerRole === (sessionRole ?? 'None')
  const canRenegotiate = !!contract && contract.status === 'Active'
  const canClose = !!contract && (contract.status === 'Active' || contract.status === 'Waiting' || contract.status === 'Negotiation')

  const hasAcceptedInHistory = (history ?? []).some((x) => x.entryType === 'ContractAccepted')
  const canRejectRenegotiation = canAccept && hasAcceptedInHistory

  const primaryAction: PrimaryAction | null = canSendDraft ? 'send' : canAccept ? 'accept' : canRenegotiate ? 'renegotiate' : null

  const templateValue = useMemo(() => {
    if (!contract) return ''
    return `${t(dayNameKey(contract.templateDayOfWeek))} ${contract.arrivalFrom}-${contract.arrivalTo}`
  }, [contract, t])

  const pendingValue = contract?.pendingAcceptanceByRole ?? 'None'
  const hasPendingAcceptance = pendingValue !== 'None'
  const pendingLabel = hasPendingAcceptance ? t('contract.fields.pending') : t('contract.fields.acceptance')
  const pendingText = hasPendingAcceptance ? t(contractRoleLabelKey(pendingValue)) : t('contract.pending.accepted')

  const defaultContractListLabel = role === 'Contractor' ? t('contractor.partnerships.title') : t('client.partnerships.title')
  const contractListBreadcrumbLabel = partnershipCompanyName
    ? `${t('contract.breadcrumbs.partnershipWith')} ${partnershipCompanyName}`
    : defaultContractListLabel

  const contractNumber = contract?.contractId ? shortContractNumber(contract.contractId) : ''

  const sortedHistory = useMemo(
    () => [...(history ?? [])].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)),
    [history],
  )
  const groupedHistory = useMemo<HistoryCard[]>(() => {
    const byKey = new Map<string, HistoryCard>()
    const cards: HistoryCard[] = []

    for (const entry of sortedHistory) {
      if (entry.entryType === 'FieldChanged') {
        const groupKey = `${entry.occurredAt}|${entry.actorRole}|${entry.entryType}`
        const existing = byKey.get(groupKey)
        if (existing) {
          existing.entries.push(entry)
          continue
        }

        const card: HistoryCard = {
          key: groupKey,
          occurredAt: entry.occurredAt,
          actorRole: entry.actorRole,
          entryType: entry.entryType,
          entries: [entry],
          primaryEntry: entry,
        }
        byKey.set(groupKey, card)
        cards.push(card)
        continue
      }

      cards.push({
        key: entry.entryId,
        occurredAt: entry.occurredAt,
        actorRole: entry.actorRole,
        entryType: entry.entryType,
        entries: [entry],
        primaryEntry: entry,
      })
    }

    for (const card of cards) {
      if (card.entryType !== 'FieldChanged') continue
      card.entries.sort((a, b) => historyFieldSortRank(a.field) - historyFieldSortRank(b.field))
    }

    return cards
  }, [sortedHistory])
  const visibleHistory = showAllHistory ? groupedHistory : groupedHistory.slice(0, 10)
  const hiddenHistoryCount = Math.max(0, groupedHistory.length - 10)

  const pendingRenegotiatedFields = useMemo(() => {
    if (!contract || !hasPendingAcceptance || !isWaitingLikeStatus) return new Set<string>()

    const firstBoundaryIndex = sortedHistory.findIndex((entry) => entry.entryType !== 'FieldChanged')
    const visibleCycleHistory = firstBoundaryIndex >= 0
      ? sortedHistory.slice(0, firstBoundaryIndex)
      : sortedHistory

    const fieldChanges = visibleCycleHistory.filter((entry) => entry.entryType === 'FieldChanged' && !!entry.field)
    if (fieldChanges.length === 0) return new Set<string>()

    const newestChangeAt = fieldChanges[0].occurredAt
    return new Set(
      fieldChanges
        .filter((entry) => entry.occurredAt === newestChangeAt)
        .map((entry) => entry.field ?? ''),
    )
  }, [contract, hasPendingAcceptance, isWaitingLikeStatus, sortedHistory])

  const isTemplateDraftRenegotiated = !!contract?.hasDraft &&
    contract.draftTemplateDayOfWeek !== null &&
    contract.draftTemplateDayOfWeek !== undefined &&
    contract.draftTemplateDayOfWeek !== contract.templateDayOfWeek

  const isArrivalDraftRenegotiated = !!contract?.hasDraft &&
    ((contract.draftArrivalFrom && contract.draftArrivalFrom !== contract.arrivalFrom) ||
      (contract.draftArrivalTo && contract.draftArrivalTo !== contract.arrivalTo))

  const isLeadTimeDraftRenegotiated = !!contract?.hasDraft &&
    contract.draftLeadTimeDays !== null &&
    contract.draftLeadTimeDays !== undefined &&
    contract.draftLeadTimeDays !== contract.leadTimeDays

  const isTemplateRenegotiated = isTemplateDraftRenegotiated || pendingRenegotiatedFields.has('TemplateDayOfWeek')
  const isArrivalRenegotiated =
    isArrivalDraftRenegotiated ||
    pendingRenegotiatedFields.has('ArrivalFrom') ||
    pendingRenegotiatedFields.has('ArrivalTo')
  const isLeadTimeRenegotiated = isLeadTimeDraftRenegotiated || pendingRenegotiatedFields.has('LeadTimeDays')

  async function handlePrimaryAction() {
    if (!contract || !primaryAction) return
    setActionError(null)

    if (primaryAction === 'renegotiate') {
      syncRenegotiationForm(contract)
      setShowRenegotiateModal(true)
      return
    }

    setBusy(true)
    try {
      if (primaryAction === 'send') {
        await contractsApi.sendContract(contract.contractId)
      } else {
        await contractsApi.acceptContract(contract.contractId)
      }
      await refresh()
    } catch (err: unknown) {
      if (isApiError(err) && err.code === 'OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP') {
        setActionError(t('contract.errors.archived'))
      } else if (isApiError(err) && err.code === 'CONTRACT_SEND_NOT_ALLOWED') {
        setActionError(t('contract.errors.sendNotAllowed'))
      } else if (isApiError(err) && err.code === 'CONTRACT_ACCEPT_NOT_ALLOWED') {
        setActionError(t('contract.errors.acceptNotAllowed'))
      } else {
        setActionError(t('contract.errors.generic'))
      }
    } finally {
      setBusy(false)
    }
  }

  function openCounterProposal() {
    if (!contract) return
    syncRenegotiationForm(contract)
    setShowRenegotiateModal(true)
  }

  async function rejectRenegotiation() {
    if (!contract) return
    setBusy(true)
    setActionError(null)
    try {
      await contractsApi.rejectContractRenegotiation(contract.contractId)
      await refresh()
    } catch (err: unknown) {
      if (isApiError(err) && err.code === 'CONTRACT_REJECT_RENEGOTIATION_NOT_ALLOWED') {
        setActionError(t('contract.errors.rejectNotAllowed'))
      } else {
        setActionError(t('contract.errors.generic'))
      }
    } finally {
      setBusy(false)
    }
  }

  async function closeContract() {
    if (!contract) return
    setBusy(true)
    setActionError(null)
    try {
      await contractsApi.closeContract(contract.contractId)
      await refresh()
    } catch (err: unknown) {
      if (isApiError(err) && err.code === 'OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP') {
        setActionError(t('contract.errors.archived'))
      } else {
        setActionError(t('contract.errors.generic'))
      }
    } finally {
      setBusy(false)
    }
  }

  function buildRenegotiationInput(): RenegotiationInput | null {
    const templateDayOfWeek = Number.parseInt(templateDayOfWeekInput, 10)
    if (!Number.isFinite(templateDayOfWeek) || templateDayOfWeek < 1 || templateDayOfWeek > 7) {
      setActionError(t('contract.errors.invalidTemplateDay'))
      return null
    }

    const arrivalFromMinutes = parseTimeToMinutes(arrivalFromInput)
    const arrivalToMinutes = parseTimeToMinutes(arrivalToInput)
    if (arrivalFromMinutes === null || arrivalToMinutes === null || arrivalFromMinutes >= arrivalToMinutes) {
      setActionError(t('contract.errors.invalidArrivalWindow'))
      return null
    }

    const leadTimeDays = Number.parseInt(leadTimeDaysInput, 10)
    if (!Number.isFinite(leadTimeDays) || leadTimeDays <= 0) {
      setActionError(t('contract.errors.invalidLeadTime'))
      return null
    }

    return {
      templateDayOfWeek,
      arrivalFrom: arrivalFromInput,
      arrivalTo: arrivalToInput,
      leadTimeDays,
    }
  }

  async function submitRenegotiation() {
    if (!contract) return

    setBusy(true)
    setActionError(null)

    const payload = buildRenegotiationInput()
    if (!payload) {
      setBusy(false)
      return
    }

    try {
      await contractsApi.requestRenegotiation(contract.contractId, payload)
      await contractsApi.sendContract(contract.contractId)
      setShowRenegotiateModal(false)
      await refresh()
    } catch (err: unknown) {
      if (isApiError(err) && err.code === 'OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP') {
        setActionError(t('contract.errors.archived'))
      } else if (isApiError(err) && err.code === 'CONTRACT_STATUS_INVALID') {
        setActionError(t('contract.errors.statusInvalid'))
      } else if (isApiError(err) && err.code === 'CONTRACT_SEND_NOT_ALLOWED') {
        setActionError(t('contract.errors.sendNotAllowed'))
      } else {
        setActionError(t('contract.errors.generic'))
      }
    } finally {
      setBusy(false)
    }
  }

  function closeRenegotiationModal() {
    if (!contract) return
    syncRenegotiationForm(contract)
    setShowRenegotiateModal(false)
  }

  return {
    normalizedContractId,
    backToContractListPath,
    contract,
    actionError,
    busy,
    showAllHistory,
    showRenegotiateModal,
    templateDayOfWeekInput,
    arrivalFromInput,
    arrivalToInput,
    leadTimeDaysInput,
    canAccept,
    canClose,
    canRejectRenegotiation,
    primaryAction,
    templateValue,
    pendingValue,
    pendingLabel,
    pendingText,
    contractListBreadcrumbLabel,
    contractNumber,
    groupedHistory,
    visibleHistory,
    hiddenHistoryCount,
    isTemplateRenegotiated,
    isArrivalRenegotiated,
    isLeadTimeRenegotiated,
    setShowAllHistory,
    setTemplateDayOfWeekInput,
    setArrivalFromInput,
    setArrivalToInput,
    setLeadTimeDaysInput,
    handlePrimaryAction,
    openCounterProposal,
    rejectRenegotiation,
    closeContract,
    submitRenegotiation,
    closeRenegotiationModal,
  }
}

