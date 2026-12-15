import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { isApiError } from '../auth/authErrors'
import { contractDetailsPath } from '../navigation/returnPaths'
import type { ClientPartnershipListItem } from './clientPartnershipsApi'
import * as clientPartnershipsApi from './clientPartnershipsApi'

const DEFAULT_CONTRACT_TERMS = {
  templateDayOfWeek: 1,
  arrivalFrom: '07:00',
  arrivalTo: '08:00',
  leadTimeDays: 7,
}

export function ClientPartnershipsPage() {
  const { t } = useI18n()
  const navigate = useNavigate()

  const [partnerships, setPartnerships] = useState<ClientPartnershipListItem[] | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyPartnershipId, setBusyPartnershipId] = useState<string | null>(null)
  useAbortableEffect((signal) => {
    clientPartnershipsApi
      .listPartnerships()
      .then((items) => {
        if (signal.aborted) return
        setPartnerships(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setPartnerships([])
      })
  }, [])

  async function refreshPartnerships() {
  const items = await clientPartnershipsApi.listPartnerships()
    setPartnerships(items)
  }

  return (
    <Card testId="client-partnerships-page">
      <div className="text-sm text-muted">{t('dashboard.client.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('client.partnerships.title')}</h1>

      <section className="mt-8" id="client-contracts-list">
        {actionError ? (
          <div
            data-testid="client-action-error"
            role="alert"
            className="mt-4 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
          >
            {actionError}
          </div>
        ) : null}

        <div className="mt-4 overflow-auto rounded-surface border border-border">
          <table data-testid="client-partnerships-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('client.partnerships.table.contractor')}</th>
                <th className="px-4 py-3 font-medium">{t('client.partnerships.table.status')}</th>
                <th className="px-4 py-3 font-medium">{t('client.partnerships.table.contract')}</th>
                <th className="px-4 py-3 font-medium">{t('client.partnerships.table.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(partnerships ?? []).map((p) => {
                const hasContract = !!p.contract?.contractId
                const isClosedContract = p.contract?.status === 'Closed'
                const showCreate = !hasContract || isClosedContract
                const showOpen = hasContract && !isClosedContract

                return (
                  <tr
                    key={p.partnershipId}
                    data-testid="client-partnership-row"
                    data-partnership-id={p.partnershipId}
                    data-is-archived={String(p.isArchived)}
                    data-contract-status={p.contract?.status ?? 'None'}
                    data-order-creation-allowed={String(p.orderCreationAllowed)}
                    className="border-t border-border"
                  >
                    <td className="px-4 py-3 text-ink">{p.contractorCompanyName}</td>
                    <td className="px-4 py-3 text-ink">
                      {p.isArchived ? t('client.partnerships.archived') : t('client.partnerships.active')}
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {p.contract ? t(`contract.status.${p.contract.status.toLowerCase()}`) : t('client.partnerships.noContract')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {showOpen ? (
                          <Button
                            type="button"
                            variant="secondary"
                            testId="client-open-contract"
                            onClick={() => navigate(contractDetailsPath('Client', p.contract!.contractId))}
                          >
                            {t('client.partnerships.openContract')}
                          </Button>
                        ) : null}

                        {showCreate ? (
                          <Button
                            type="button"
                            variant="secondary"
                            testId="client-create-contract"
                            disabled={p.isArchived || busyPartnershipId === p.partnershipId}
                            onClick={async () => {
  setActionError(null)
                              setBusyPartnershipId(p.partnershipId)

                              try {
                                const created = await clientPartnershipsApi.createDemolitionContract(
                                  p.partnershipId,
                                  DEFAULT_CONTRACT_TERMS,
                                )
                                await refreshPartnerships()
                                navigate(contractDetailsPath('Client', created.contractId))
                              } catch (err: unknown) {
                                if (isApiError(err) && err.code === 'CONTRACT_ALREADY_EXISTS') {
                                  setActionError(t('client.partnerships.errors.contractAlreadyExists'))
                                } else if (isApiError(err) && err.code === 'OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP') {
                                  setActionError(t('client.partnerships.errors.archived'))
                                } else {
                                  setActionError(t('client.partnerships.errors.generic'))
                                }
                              } finally {
                                setBusyPartnershipId(null)
                              }
                            }}
                          >
                            {t('client.partnerships.createContract')}
                          </Button>
                        ) : null}

                        {p.isArchived ? (
                          <div data-testid="client-partnership-archived" className="text-xs text-muted">
                            {t('client.partnerships.errors.archived')}
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {partnerships?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={4}>
                    {t('client.partnerships.table.empty')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </Card>
  )
}

