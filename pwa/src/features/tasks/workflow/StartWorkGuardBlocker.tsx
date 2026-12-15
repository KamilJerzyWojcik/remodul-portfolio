import { Button, Card } from '@remodul/ui-web'
import { useI18n } from '../../../i18n/I18nProvider'
import type { StartWorkGuardState } from './workflowTypes'

function getGuardCopy(
  guardState: StartWorkGuardState,
  t: ReturnType<typeof useI18n>['t'],
): { title: string; body: string } {
  if (guardState === 'error') {
    return {
      title: t('workflow.during.guard.errorTitle'),
      body: t('workflow.during.guard.errorBody'),
    }
  }

  return {
    title: t('workflow.during.guard.loadingTitle'),
    body: t('workflow.during.guard.loadingBody'),
  }
}

export function StartWorkGuardBlocker({
  guardState,
  onRetry,
}: {
  guardState: StartWorkGuardState
  onRetry: () => void
}) {
  const { t } = useI18n()
  const copy = getGuardCopy(guardState, t)

  return (
    <Card testId="pwa-start-work-guard-blocker" className="space-y-3 text-center">
      <h1 className="text-xl font-semibold text-ink">{copy.title}</h1>
      <p className="text-sm text-muted">{copy.body}</p>
      {guardState === 'error' ? (
        <div className="flex justify-center">
          <Button testId="pwa-start-work-guard-retry" onClick={onRetry}>
            {t('workflow.during.guard.retry')}
          </Button>
        </div>
      ) : null}
    </Card>
  )
}
