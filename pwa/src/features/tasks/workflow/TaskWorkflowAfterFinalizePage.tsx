import { Button, Card } from '@remodul/ui-web'
import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { usePwaTasksRuntime } from '../PwaTasksRuntimeContext'
import { buildAfterWorkCompletedPath } from './afterWorkPaths'
import { useAfterWorkflow } from './useAfterWorkflow'

export function TaskWorkflowAfterFinalizePage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { afterWork, finalizeAfter, isSnapshotRestorePending, refreshWorkflow } = useAfterWorkflow(orderId)
  const { retainCompletedTaskDetail } = usePwaTasksRuntime()
  const [finalizeError, setFinalizeError] = useState<string | null>(null)
  const isFinalizingRef = useRef(false)

  const detailsPath = orderId ? `/tasks/${orderId}` : '/tasks'

  const runFinalize = useCallback(async () => {
    if (!orderId || isFinalizingRef.current) {
      return
    }

    isFinalizingRef.current = true
    setFinalizeError(null)
    retainCompletedTaskDetail(orderId)

    try {
      await finalizeAfter()
      retainCompletedTaskDetail(orderId)
      navigate(buildAfterWorkCompletedPath(orderId), { replace: true })
    } catch (finalizeFailure) {
      isFinalizingRef.current = false
      setFinalizeError(finalizeFailure instanceof Error ? finalizeFailure.message : 'finalize_failed')
    }
  }, [finalizeAfter, navigate, orderId, retainCompletedTaskDetail])

  useEffect(() => {
    if (!orderId || isSnapshotRestorePending || afterWork.guardState === 'loading') {
      return
    }

    if (afterWork.state === 'completed') {
      retainCompletedTaskDetail(orderId)
      navigate(buildAfterWorkCompletedPath(orderId), { replace: true })
      return
    }

    if (afterWork.guardState === 'error') {
      return
    }

    if (afterWork.state !== 'approved') {
      navigate(detailsPath, { replace: true })
      return
    }

    let disposed = false
    queueMicrotask(() => {
      if (!disposed) {
        void runFinalize()
      }
    })

    return () => {
      disposed = true
    }
  }, [afterWork.guardState, afterWork.state, detailsPath, isSnapshotRestorePending, navigate, orderId, retainCompletedTaskDetail, runFinalize])

  async function handleRetry() {
    if (afterWork.guardState === 'error') {
      await refreshWorkflow().catch(() => undefined)
      return
    }

    await runFinalize()
  }

  function handleBack() {
    navigate(detailsPath, { replace: true })
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  const showError = afterWork.guardState === 'error' || finalizeError !== null
  const errorBody = t('workflow.afterFinalize.page.errorSubtitle')

  return (
    <PwaScreenScaffold
      testId="pwa-after-work-finalize-page"
      contentClassName="min-h-[calc(100vh-3rem)] items-center justify-center"
    >
      <Card className="w-full max-w-xl space-y-6 border border-border bg-surface px-6 py-8 text-center shadow-subtle">
          {showError ? (
            <>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-danger-border bg-danger-surface text-danger-ink">
                <AlertCircle className="h-8 w-8" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('workflow.afterFinalize.page.errorTitle')}</h1>
                <p className="text-sm leading-6 text-muted">{errorBody}</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Button testId="pwa-after-work-finalize-retry" onClick={() => void handleRetry()}>
                  {t('workflow.afterFinalize.page.retry')}
                </Button>
                <Button
                  testId="pwa-after-work-finalize-back"
                  variant="secondary"
                  onClick={handleBack}
                >
                  {t('workflow.afterFinalize.page.back')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-info-border bg-info-surface text-info-ink">
                <LoaderCircle className="h-8 w-8 animate-spin" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('workflow.afterFinalize.page.title')}</h1>
                <p className="text-sm leading-6 text-muted">{t('workflow.afterFinalize.page.subtitle')}</p>
              </div>
            </>
          )}
      </Card>
    </PwaScreenScaffold>
  )
}
