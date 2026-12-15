import { IconButton } from '@remodul/ui-web'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import type { PwaRouteChromeMode } from './PwaAppShell'
import { PwaConnectionStatus } from './PwaConnectionStatus'
import { PwaHeaderOptionsButton } from './PwaHeaderOptionsButton'
import type { PwaHeaderRefreshAction } from './PwaHeaderRefreshContext'

export function PwaAppHeader({
  title,
  backTarget,
  chromeMode = 'standard',
  isOnline,
  isRefreshDisabled = false,
  isRefreshLoading = false,
  onBack,
  onRefresh,
  refreshAction,
}: {
  title: string
  backTarget: string | null
  chromeMode?: PwaRouteChromeMode
  isOnline: boolean
  isRefreshDisabled?: boolean
  isRefreshLoading?: boolean
  onBack: (target: string) => void
  onRefresh?: () => void
  refreshAction?: PwaHeaderRefreshAction | null
}) {
  const { t } = useI18n()

  return (
    <header
      data-testid="pwa-app-header"
      data-chrome-mode={chromeMode}
      className={[
        'sticky top-0 z-30 border-b border-border/80 px-3 py-2 text-ink backdrop-blur',
        chromeMode === 'focused'
          ? 'bg-surface/98'
          : chromeMode === 'success'
            ? 'bg-success-surface/95'
            : chromeMode === 'blocking'
              ? 'bg-info-surface/95'
              : 'bg-surface/95',
      ].join(' ')}
    >
      <div className="mx-auto grid max-w-4xl grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2">
        <div className="flex h-11 items-center">
          {backTarget ? (
            <IconButton
              testId="pwa-shell-back"
              type="button"
              variant="ghost"
              className="min-h-11 min-w-11"
              label={t('shell.back')}
              icon={<ArrowLeft className="h-5 w-5" aria-hidden="true" />}
              onClick={() => onBack(backTarget)}
            />
          ) : null}
        </div>

        <h1
          data-testid="pwa-app-header-title"
          className="truncate text-center text-base font-semibold leading-6 text-ink"
        >
          {title}
        </h1>

        <div className="flex min-h-11 items-center justify-end gap-1">
          {refreshAction ? (
            <IconButton
              testId="pwa-header-refresh"
              type="button"
              variant="ghost"
              className="min-h-11 min-w-11"
              label={refreshAction.label}
              loading={isRefreshLoading}
              disabled={isRefreshDisabled || isRefreshLoading}
              icon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
              onClick={onRefresh}
            />
          ) : null}
          <PwaConnectionStatus isOnline={isOnline} />
          <PwaHeaderOptionsButton />
        </div>
      </div>
    </header>
  )
}
