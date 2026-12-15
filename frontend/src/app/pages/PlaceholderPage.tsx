import { useI18n } from '../../i18n/I18nProvider'
import { Card } from '../../shared/ui/Card'

export function PlaceholderPage({
  titleKey,
  testId,
}: {
  titleKey: string
  testId: string
}) {
  const { t } = useI18n()

  return (
    <Card testId={testId}>
      <div className="text-sm text-muted">{t(titleKey)}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('placeholder.title')}</h1>
    </Card>
  )
}

