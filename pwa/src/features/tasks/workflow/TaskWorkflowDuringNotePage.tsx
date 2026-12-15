import { Button, Callout, Card, TextareaAutoGrow } from '@remodul/ui-web'
import { ArrowLeft, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { buildDuringWorkflowOverviewPath } from './duringPaths'
import { isDuringWorkflowOpen, useDuringWorkflow } from './useDuringWorkflow'

const NOTE_MAX_LENGTH = 300

export function TaskWorkflowDuringNotePage() {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { t } = useI18n()
  const { workflow, guardState, addNote, refreshWorkflow } = useDuringWorkflow(orderId)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const normalizedBody = body.trim()
  const counter = useMemo(() => `${normalizedBody.length}/${NOTE_MAX_LENGTH}`, [normalizedBody.length])

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (guardState !== 'ready') {
    return (
      <PwaScreenScaffold contentMaxWidth="xl">
        <StartWorkGuardBlocker guardState={guardState} onRetry={() => void refreshWorkflow()} />
      </PwaScreenScaffold>
    )
  }

  if (!isDuringWorkflowOpen(workflow)) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  const resolvedOrderId = orderId

  async function handleSave() {
    if (!normalizedBody) {
      setError(t('workflow.during.note.required'))
      return
    }

    if (normalizedBody.length > NOTE_MAX_LENGTH) {
      setError(t('workflow.during.note.maxLength'))
      return
    }

    setSaving(true)
    setError(null)
    try {
      await addNote(normalizedBody)
      navigate(buildDuringWorkflowOverviewPath(resolvedOrderId))
    } catch {
      setError(t('workflow.during.note.saveError'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <PwaScreenScaffold testId="pwa-during-note-page" contentMaxWidth="xl">
      <Button
        variant="ghost"
        size="sm"
        leftIcon={<ArrowLeft className="h-4 w-4" />}
        onClick={() => navigate(buildDuringWorkflowOverviewPath(orderId))}
      >
        {t('workflow.during.note.back')}
      </Button>

      <Card className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.during.note.eyebrow')}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('workflow.during.note.title')}</h1>
        </div>
        <p className="text-sm leading-6 text-muted">{t('workflow.during.note.description')}</p>
      </Card>

      {error ? (
        <Callout tone="danger" role="alert" testId="pwa-during-note-error-summary">
          {error}
        </Callout>
      ) : null}

      <Card className="space-y-3">
        <TextareaAutoGrow
          id="foreman-additional-note"
          testId="pwa-during-note-body"
          label={t('workflow.during.note.bodyLabel')}
          hint={t('workflow.during.note.bodyHint')}
          value={body}
          onChange={(event) => {
            setBody(event.currentTarget.value)
            if (error) {
              setError(null)
            }
          }}
          minRows={5}
        />
        <div
          data-testid="pwa-during-note-count"
          className={normalizedBody.length > NOTE_MAX_LENGTH ? 'ui-text-danger text-right text-sm' : 'text-right text-sm text-muted'}
        >
          {counter}
        </div>
      </Card>

      <Button
        testId="pwa-during-note-save"
        size="lg"
        leftIcon={<Save className="h-5 w-5" />}
        disabled={saving}
        onClick={() => void handleSave()}
      >
        {t('workflow.during.note.save')}
      </Button>
    </PwaScreenScaffold>
  )
}
