import { Button, Card } from '@remodul/ui-web'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { usePwaTasksRuntime } from '../PwaTasksRuntimeContext'

function readOrderNumber(
  orderId: string,
  details: ReturnType<typeof usePwaTasksRuntime>['details'],
  tasks: ReturnType<typeof usePwaTasksRuntime>['tasks'],
): string | null {
  return details[orderId]?.orderNumber ?? tasks.find((task) => task.orderId === orderId)?.orderNumber ?? null
}

export function TaskWorkflowAfterCompletedPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { details, refreshTasks, tasks } = usePwaTasksRuntime()
  const [orderNumber] = useState(() => (
    orderId ? readOrderNumber(orderId, details, tasks) : null
  ))

  async function handleBackToList() {
    await refreshTasks().catch(() => undefined)
    navigate('/tasks', { replace: true })
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  const orderLabel = orderNumber
    ? `${t('workflow.afterCompleted.page.orderPrefix')} ${orderNumber}`
    : null

  return (
    <PwaScreenScaffold
      testId="pwa-after-work-completed-page"
      contentClassName="min-h-[calc(100vh-3rem)] items-center justify-center"
    >
      <Card className="w-full max-w-2xl border border-success-border bg-[radial-gradient(circle_at_top,var(--gradient-accent-soft),transparent_40%),linear-gradient(180deg,var(--color-surface),var(--color-surface))] px-6 py-10 text-center shadow-lg">
          <div className="mx-auto flex max-w-xl flex-col items-center gap-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-success-border bg-success-surface text-success-ink shadow-sm">
              <CheckCircle2 className="h-10 w-10" />
            </div>

            <div className="space-y-3">
              {orderLabel ? (
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">{orderLabel}</p>
              ) : null}
              <h1
                data-testid="pwa-after-work-completed-title"
                className="text-3xl font-semibold tracking-tight text-ink"
              >
                {t('workflow.afterCompleted.page.title')}
              </h1>
              <p className="mx-auto max-w-lg text-sm leading-7 text-muted">
                {t('workflow.afterCompleted.page.subtitle')}
              </p>
            </div>

            <Button
              testId="pwa-after-work-completed-action"
              className="min-h-14 w-full max-w-md justify-center rounded-[1.35rem] text-base font-semibold"
              onClick={() => void handleBackToList()}
            >
              {t('workflow.afterCompleted.page.button')}
            </Button>
          </div>
      </Card>
    </PwaScreenScaffold>
  )
}
