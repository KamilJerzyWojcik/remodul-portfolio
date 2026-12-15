import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { DashboardEventsPanel } from '../dashboard/DashboardEventsPanel'
import type { ClientPartnershipListItem } from './clientPartnershipsApi'
import { hasOrderCreationCapability, loadClientPartnerships } from '../partnerships/clientPartnershipsService'

export function ClientDashboardPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [partnerships, setPartnerships] = useState<ClientPartnershipListItem[] | null>(null)
  useAbortableEffect((signal) => {    loadClientPartnerships()
      .then((items) => {
        if (!signal.aborted) setPartnerships(items)
      })
      .catch(() => {
        if (!signal.aborted) setPartnerships([])
      })
  }, [])

  const canCreateOrder = useMemo(
    () => (partnerships === null ? true : hasOrderCreationCapability(partnerships)),
    [partnerships],
  )

  return (
    <Card testId="client-page">
      <div className="text-sm text-muted">{t('dashboard.client.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('dashboard.client.title')}</h1>

      <DashboardEventsPanel />

      <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
        {canCreateOrder ? (
          <Button type="button" testId="client-create-order" onClick={() => navigate('/orders-v2/specialist/new')}>
            {t('orders.wizard.create')}
          </Button>
        ) : (
          <Button type="button" testId="client-add-contract" onClick={() => navigate('/client/partnerships')}>
            {t('orders.entryGuard.addContractCta')}
          </Button>
        )}
      </div>
    </Card>
  )
}
