import { Button } from '@remodul/ui-web'
import { useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { usePwaRuntime } from '../../features/runtime/PwaRuntimeContext'

function getReturnTo(pathname: string, search: string): string {
  if (pathname === '/options') {
    return '/tasks'
  }

  return `${pathname}${search}`
}

export function PwaUpdateBanner() {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const { updatePrompt } = usePwaRuntime()

  if (!updatePrompt) {
    return null
  }

  const title = updatePrompt.reason === 'waiting-worker'
    ? t('update.waitingWorkerTitle')
    : t('update.newReleaseTitle')

  return (
    <div data-testid="pwa-update-banner" className="border-b border-warning-border bg-warning-surface px-4 py-3 text-warning-ink">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
        <p className="text-sm font-semibold">{title}</p>
        <Button
          testId="pwa-update-banner-open-options"
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            navigate('/options', {
              state: {
                returnTo: getReturnTo(location.pathname, location.search),
              },
            })
          }}
        >
          {t('update.bannerAction')}
        </Button>
      </div>
    </div>
  )
}
