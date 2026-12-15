import { Button, Card } from '@remodul/ui-web'
import { CheckCircle2 } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'

export function WarehousemanTaskCompletedPage() {
  const navigate = useNavigate()
  const { t } = useI18n()

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      navigate('/tasks', { replace: true })
    }, 1500)

    return () => window.clearTimeout(timeoutId)
  }, [navigate])

  return (
    <PwaScreenScaffold
      testId="pwa-warehouseman-task-completed-page"
      contentMaxWidth="xl"
      contentClassName="min-h-[calc(100vh-4rem)] justify-center"
    >
      <Card className="flex w-full flex-col items-center gap-5 text-center">
          <div className="rounded-full border border-success-border bg-success-surface p-4 text-success-ink">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <div className="space-y-2">
            <h1 data-testid="pwa-warehouseman-task-completed-title" className="text-2xl font-semibold text-ink">
              {t('warehousemanTasks.completed.title')}
            </h1>
            <p className="text-sm text-muted">{t('warehousemanTasks.completed.body')}</p>
          </div>
          <Button testId="pwa-warehouseman-task-completed-back" onClick={() => navigate('/tasks')}>
            {t('warehousemanTasks.completed.back')}
          </Button>
      </Card>
    </PwaScreenScaffold>
  )
}
