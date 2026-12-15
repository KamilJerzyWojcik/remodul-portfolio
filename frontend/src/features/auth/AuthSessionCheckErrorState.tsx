import { useI18n } from '../../i18n/I18nProvider'
import { EmptyState } from '../../shared/ui/EmptyState'

export function AuthSessionCheckErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()

  return (
    <EmptyState
      variant="error"
      title={t('auth.sessionCheck.title')}
      description={t('auth.sessionCheck.description')}
      action={{
        label: t('auth.sessionCheck.retry'),
        onClick: onRetry,
        variant: 'secondary',
      }}
      testId="auth-session-check-error"
    />
  )
}
