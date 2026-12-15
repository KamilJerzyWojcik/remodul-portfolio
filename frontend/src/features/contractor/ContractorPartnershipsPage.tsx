import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { contractDetailsPath } from '../navigation/returnPaths'
import type { ContractorPartnershipListItem } from './contractorPartnershipsApi'
import * as contractorPartnershipsApi from './contractorPartnershipsApi'

export function ContractorPartnershipsPage() {
  const { t } = useI18n()
  const navigate = useNavigate()

  const [partnerships, setPartnerships] = useState<ContractorPartnershipListItem[] | null>(null)
  useAbortableEffect((signal) => {
    contractorPartnershipsApi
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

  return (
    <Card testId="contractor-partnerships-page">
      <div className="text-sm text-muted">{t('dashboard.contractor.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('contractor.partnerships.title')}</h1>

      <section className="mt-8" id="contractor-contracts-list">
        <div className="mt-4 overflow-auto rounded-surface border border-border">
          <table data-testid="contractor-partnerships-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('contractor.partnerships.table.client')}</th>
                <th className="px-4 py-3 font-medium">{t('contractor.partnerships.table.status')}</th>
                <th className="px-4 py-3 font-medium">{t('contractor.partnerships.table.contract')}</th>
                <th className="px-4 py-3 font-medium">{t('contractor.partnerships.table.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(partnerships ?? []).map((p) => (
                <tr
                  key={p.partnershipId}
                  data-testid="contractor-partnership-row"
                  data-partnership-id={p.partnershipId}
                  data-is-archived={String(p.isArchived)}
                  data-contract-status={p.contract?.status ?? 'None'}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 text-ink">{p.clientCompanyName}</td>
                  <td className="px-4 py-3 text-ink">
                    {p.isArchived ? t('contractor.partnerships.archived') : t('contractor.partnerships.active')}
                  </td>
                  <td className="px-4 py-3 text-ink">
                    {p.contract ? t(`contract.status.${p.contract.status.toLowerCase()}`) : t('contractor.partnerships.noContract')}
                  </td>
                  <td className="px-4 py-3">
                    {p.contract ? (
                      <Button
                        type="button"
                        variant="secondary"
                        testId="contractor-open-contract"
                        onClick={() => navigate(contractDetailsPath('Contractor', p.contract!.contractId))}
                      >
                        {t('contractor.partnerships.openContract')}
                      </Button>
                    ) : (
                      <div data-testid="contractor-no-contract-info" className="text-xs text-muted">
                        {t('contractor.partnerships.noContractInfo')}
                      </div>
                    )}
                  </td>
                </tr>
              ))}

              {partnerships?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={4}>
                    {t('contractor.partnerships.table.empty')}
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
