import { Button, Card } from '@remodul/ui-web'
import { useI18n } from '../../i18n/I18nProvider'
import { useAuth } from './AuthContext'

type AuthRetryCardProps = {
  className?: string
  headingAs?: 'h1' | 'h2'
  testIdPrefix?: string
}

export function AuthRetryCard({
  className,
  headingAs: Heading = 'h2',
  testIdPrefix = 'pwa-auth-retry',
}: AuthRetryCardProps) {
  const { t } = useI18n()
  const { logout, retrySessionCheck } = useAuth()

  return (
    <Card data-testid={`${testIdPrefix}-card`} className={className}>
      <div className="space-y-2">
        <Heading className="text-2xl font-semibold text-ink">{t('auth.retry.title')}</Heading>
        <p className="text-sm text-muted">{t('auth.retry.body')}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button testId={`${testIdPrefix}-action`} onClick={() => void retrySessionCheck()}>
          {t('auth.retry.retryAction')}
        </Button>
        <Button testId={`${testIdPrefix}-logout`} variant="secondary" onClick={logout}>
          {t('auth.retry.logoutAction')}
        </Button>
      </div>
    </Card>
  )
}
