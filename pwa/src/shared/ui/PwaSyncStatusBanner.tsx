import { Button, Callout } from '@remodul/ui-web'
import { AlertTriangle, WifiOff } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'

export function PwaOfflineWorkNotice({ className = '' }: { className?: string }) {
  const { t } = useI18n()

  return (
    <div
      data-testid="pwa-sync-status-banner"
      role="status"
      className={[
        'flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-950',
        className,
      ].filter(Boolean).join(' ')}
    >
      <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t('sync.offline.title')}</p>
        <p className="text-sm leading-6">{t('sync.offline.body')}</p>
      </div>
    </div>
  )
}

export function PwaRealtimeStaleDataNotice({
  className = '',
  onRefresh,
}: {
  className?: string
  onRefresh: () => Promise<void> | void
}) {
  const { t } = useI18n()

  return (
    <Callout
      testId="pwa-realtime-stale-data-notice"
      role="status"
      tone="warning"
      className={[
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between',
        className,
      ].filter(Boolean).join(' ')}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold">{t('sync.error.title')}</p>
          <p className="text-sm leading-6">{t('sync.error.body')}</p>
        </div>
      </div>
      <Button
        testId="pwa-realtime-stale-data-refresh"
        type="button"
        variant="secondary"
        className="w-full shrink-0 sm:w-auto"
        onClick={() => void onRefresh()}
      >
        {t('sync.error.action')}
      </Button>
    </Callout>
  )
}
