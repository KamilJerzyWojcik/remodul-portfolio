import { useI18n } from '../../i18n/I18nProvider'

export function PwaConnectionStatus({ isOnline }: { isOnline: boolean }) {
  const { t } = useI18n()

  return (
    <div
      data-testid="pwa-connection-status"
      className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-semibold text-muted"
      aria-live="polite"
    >
      <span
        className={[
          'h-2 w-2 rounded-full',
          isOnline ? 'bg-success-accent' : 'bg-warning-ink',
        ].join(' ')}
        aria-hidden="true"
      />
      <span>{isOnline ? t('shell.connection.online') : t('shell.connection.offline')}</span>
    </div>
  )
}
