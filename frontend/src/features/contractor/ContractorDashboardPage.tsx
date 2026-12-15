import { useI18n } from '../../i18n/I18nProvider'
import { Card } from '../../shared/ui/Card'
import { DashboardEventsPanel } from '../dashboard/DashboardEventsPanel'

export function ContractorDashboardPage() {
  const { t } = useI18n()

  return (
    <Card testId="contractor-page">
      <div className="text-sm text-muted">{t('dashboard.contractor.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('dashboard.contractor.title')}</h1>
      <DashboardEventsPanel />
    </Card>
  )
}
