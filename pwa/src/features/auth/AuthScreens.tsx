import { Card } from '@remodul/ui-web'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'
import { AuthRetryCard } from './AuthRetryCard'

export function AuthLoadingPage() {
  const { t } = useI18n()

  return (
    <PwaScreenScaffold
      testId="pwa-auth-loading-page"
      contentClassName="min-h-[calc(100vh-5rem)] justify-center"
    >
      <Card className="mx-auto flex w-full max-w-md flex-col gap-3 text-center">
        <h1 className="text-2xl font-semibold text-ink">{t('auth.loading.title')}</h1>
      </Card>
    </PwaScreenScaffold>
  )
}

export function AuthRetryPage() {
  return (
    <PwaScreenScaffold
      testId="pwa-auth-retry-page"
      contentClassName="min-h-[calc(100vh-5rem)] justify-center"
    >
      <AuthRetryCard className="mx-auto flex w-full max-w-md flex-col gap-6" headingAs="h1" />
    </PwaScreenScaffold>
  )
}
