import { Card } from '../../shared/ui/Card'
import { useI18n } from '../../i18n/I18nProvider'

export function OrdersV2NoAccessPage() {
  const { t } = useI18n()

  return (
    <Card testId="orders-v2-no-access-page" className="max-w-2xl">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted">{t('ordersV2.noAccess.eyebrow')}</p>
        <h1 className="text-2xl font-semibold text-ink">{t('ordersV2.noAccess.title')}</h1>
        <p className="text-sm leading-6 text-muted">{t('ordersV2.noAccess.description')}</p>
      </div>
    </Card>
  )
}
