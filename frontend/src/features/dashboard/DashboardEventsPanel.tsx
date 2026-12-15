import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { formatLocalDateTimeToMinute } from '../../shared/services/timeService'
import { Button } from '../../shared/ui/Button'
import { useAuth } from '../auth/AuthProvider'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'
import * as contractorPartnershipsApi from '../contractor/contractorPartnershipsApi'
import { contractDetailsPath, isCompanyRole } from '../navigation/returnPaths'
import { buildDashboardEventMessage } from './dashboardEventMessages'
import type { DashboardEvent } from './dashboardApi'
import * as dashboardApi from './dashboardApi'

type PartyRole = 'Client' | 'Contractor'

type ContractState = {
  contractId: string
  status: string
  pendingAcceptanceByRole: string
  counterpartyName: string
}

type DashboardEventPayload = {
  ContractId?: string
  RequestedByRole?: number | string
}

type ContractRow = {
  rowKind: 'contract'
  eventId: string
  eventType: string
  contractId: string
  counterpartyName: string
  message: string
  occurredAt: string | null
}

type DashboardRow = ContractRow

function tryParsePayload(payloadJson: string): DashboardEventPayload | null {
  try {
    const parsed = JSON.parse(payloadJson) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as DashboardEventPayload
  } catch {
    return null
  }
}

function requestedByRoleFromPayload(payload: DashboardEventPayload | null): PartyRole | null {
  const v = payload?.RequestedByRole
  if (v === 1 || v === 'Client') return 'Client'
  if (v === 2 || v === 'Contractor') return 'Contractor'
  return null
}

function contractIdFromPayload(payload: DashboardEventPayload | null): string | null {
  const id = payload?.ContractId
  return typeof id === 'string' && id.length > 0 ? id : null
}

function contractActionLabel(t: (key: string) => string, eventType: string): string {
  if (eventType === 'ContractNeedsAcceptance') return t('dashboard.events.actions.confirmContract')
  if (eventType === 'ContractRenegotiationRequested') return t('dashboard.events.actions.acceptNewTerms')
  return t('dashboard.events.openContract')
}

const CONTRACT_ACTION_EVENT_TYPES = new Set(['ContractNeedsAcceptance', 'ContractRenegotiationRequested'])

export function DashboardEventsPanel() {
  const { session } = useAuth()
  const { language, t } = useI18n()
  const navigate = useNavigate()

  const [events, setEvents] = useState<DashboardEvent[] | null>(null)
  const [contractStates, setContractStates] = useState<ContractState[]>([])
  const sessionRole = session?.role

  useAbortableEffect((signal) => {
    dashboardApi
      .listDashboardEvents()
      .then((items) => {
        if (signal.aborted) return
        setEvents(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setEvents([])
      })
  }, [])

  useAbortableEffect((signal) => {
    if ((sessionRole !== 'Client' && sessionRole !== 'Contractor')) {
      return
    }

    const loadContractStates = async () => {
      try {
        if (sessionRole === 'Client') {
          const partnerships = await clientPartnershipsApi.listPartnerships()
          if (signal.aborted) return

          const nextStates: ContractState[] = []
          for (const item of partnerships) {
            if (!item.contract) continue
            nextStates.push({
              contractId: item.contract.contractId,
              status: item.contract.status,
              pendingAcceptanceByRole: item.contract.pendingAcceptanceByRole,
              counterpartyName: item.contractorCompanyName,
            })
          }
          setContractStates(nextStates)
          return
        }

        const partnerships = await contractorPartnershipsApi.listPartnerships()
        if (signal.aborted) return

        const nextStates: ContractState[] = []
        for (const item of partnerships) {
          if (!item.contract) continue
          nextStates.push({
            contractId: item.contract.contractId,
            status: item.contract.status,
            pendingAcceptanceByRole: item.contract.pendingAcceptanceByRole,
            counterpartyName: item.clientCompanyName,
          })
        }
        setContractStates(nextStates)
      } catch {
        if (!signal.aborted) setContractStates([])
      }
    }

    loadContractStates()
  }, [sessionRole])

  const rows = useMemo<DashboardRow[]>(() => {
    const latestContractActionByContractId = new Map<string, { eventType: string; occurredAt: string; requestedByRole: PartyRole | null }>()
    for (const eventItem of events ?? []) {
      const payload = tryParsePayload(eventItem.payloadJson)

      if (CONTRACT_ACTION_EVENT_TYPES.has(eventItem.eventType)) {
        const contractId = contractIdFromPayload(payload)
        if (!contractId) continue

        const current = latestContractActionByContractId.get(contractId)
        if (!current || Date.parse(eventItem.occurredAt) > Date.parse(current.occurredAt)) {
          latestContractActionByContractId.set(contractId, {
            eventType: eventItem.eventType,
            occurredAt: eventItem.occurredAt,
            requestedByRole: requestedByRoleFromPayload(payload),
          })
        }
      }
    }

    const contractRows: ContractRow[] = (sessionRole === 'Client' || sessionRole === 'Contractor')
      ? contractStates
          .filter((state) => state.status === 'Waiting' && state.pendingAcceptanceByRole === sessionRole)
          .map((state) => {
            const latestAction = latestContractActionByContractId.get(state.contractId)
            const eventType = latestAction?.eventType === 'ContractRenegotiationRequested'
              ? 'ContractRenegotiationRequested'
              : 'ContractNeedsAcceptance'
            const requestedByRole = latestAction?.requestedByRole ?? (sessionRole === 'Client' ? 'Contractor' : 'Client')
            return {
              rowKind: 'contract' as const,
              eventId: `contract-${state.contractId}`,
              eventType,
              contractId: state.contractId,
              counterpartyName: state.counterpartyName,
              message: buildDashboardEventMessage(t, {
                eventType,
                orderNumber: '',
                requestedByRole,
                rejectionReason: '',
              }),
              occurredAt: latestAction?.occurredAt ?? null,
            }
          })
      : []

    return contractRows.sort((a, b) => {
      const aTime = a.occurredAt ? Date.parse(a.occurredAt) : 0
      const bTime = b.occurredAt ? Date.parse(b.occurredAt) : 0
      return bTime - aTime
    })
  }, [contractStates, events, sessionRole, t])

  if (rows.length === 0) return null

  return (
    <section className="mt-8" id="dashboard-events-list" data-testid="dashboard-events">
      <div className="text-sm font-medium text-ink">{t('dashboard.events.title')}</div>

      <div className="mt-4 overflow-hidden rounded-surface border border-border bg-surface2">
        {(rows ?? []).map((row) => (
          <div
            key={row.eventId}
            data-testid="dashboard-event-row"
            data-event-id={row.eventId}
            data-row-kind={row.rowKind}
            data-event-type={row.eventType}
            data-contract-id={row.contractId}
            data-counterparty-name={row.counterpartyName}
            className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 first:border-t-0"
          >
            <div className="min-w-0">
              <div className="truncate text-sm text-ink">{row.message}</div>
              {row.contractId && row.counterpartyName ? (
                <div data-testid="dashboard-event-contract-counterparty" className="mt-1 text-xs text-muted">
                  {t('dashboard.events.contractWith')}: {row.counterpartyName}
                </div>
              ) : null}
              {row.occurredAt ? <div className="mt-1 text-xs text-muted">{formatLocalDateTimeToMinute(row.occurredAt, language)}</div> : null}
            </div>

            {session ? (
              <Button
                type="button"
                variant="secondary"
                testId="dashboard-event-open-contract"
                onClick={() => {
                  if (!isCompanyRole(session.role)) return
                  navigate(contractDetailsPath(session.role, row.contractId))
                }}
              >
                {contractActionLabel(t, row.eventType)}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
