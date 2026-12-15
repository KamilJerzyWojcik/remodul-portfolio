import { Badge, Button, Callout, Card } from '@remodul/ui-web'
import { CirclePlus, FileText } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { localeForLanguage } from '../../../i18n/locale'
import { PwaBottomSheet, PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { useOnlineStatus } from '../../../shared/useOnlineStatus'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { DuringAddObjectSheet } from './DuringAddObjectSheet'
import { buildDuringWorkflowCroPath, buildDuringWorkflowNotePath, buildDuringWorkflowObjectPath } from './duringPaths'
import type { DuringOverviewVm } from './duringWorkflowModel'
import type { DuringNoteSyncState } from './duringWorkflowTypes'
import { isDuringWorkflowOpen, useDuringWorkflow } from './useDuringWorkflow'
import { useWarehouseDeliveryObjectCatalog } from './useWarehouseDeliveryObjectCatalog'

function DuringRow({
  label,
  badge,
  onClick,
  testId,
}: {
  label: string
  badge: string | null
  onClick: () => void
  testId?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="ui-focus-ring flex w-full items-center justify-between rounded-[1.25rem] border border-border bg-surface px-4 py-4 text-left transition hover:border-primary/25"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate text-base font-semibold text-ink">{label}</span>
        {badge ? <Badge tone={badge === 'CRO' ? 'brand' : 'muted'}>{badge}</Badge> : null}
      </div>
    </button>
  )
}

function buildCompletionBlockerMessages(
  overview: DuringOverviewVm,
  t: ReturnType<typeof useI18n>['t'],
): string[] {
  const messages: string[] = []
  const objectNames = overview.todoItems.map((item) => item.name.trim() || t('workflow.during.page.unnamedObject'))

  if (objectNames.length === 1) {
    messages.push(`${t('workflow.during.page.blockers.objectPrefix')}${objectNames[0]}${t('workflow.during.page.blockers.objectSuffix')}`)
  } else if (objectNames.length > 1) {
    messages.push(`${t('workflow.during.page.blockers.objectsPrefix')}${objectNames.join(', ')}${t('workflow.during.page.blockers.objectSuffix')}`)
  }

  if (overview.croRow && !overview.croRow.done) {
    messages.push(t('workflow.during.page.blockers.cro'))
  }

  return messages
}

function getNoteStatusLabel(status: DuringNoteSyncState, t: ReturnType<typeof useI18n>['t']): string {
  if (status === 'queued') {
    return t('workflow.during.notes.queued')
  }
  if (status === 'syncing') {
    return t('workflow.during.notes.syncing')
  }
  if (status === 'error') {
    return t('workflow.during.notes.error')
  }

  return t('workflow.during.notes.synced')
}

function getNoteStatusVariant(status: DuringNoteSyncState): 'success' | 'warning' | 'danger' | 'muted' {
  if (status === 'synced') {
    return 'success'
  }
  if (status === 'error') {
    return 'danger'
  }
  if (status === 'syncing') {
    return 'warning'
  }

  return 'muted'
}

export function TaskWorkflowDuringPage() {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { language, t } = useI18n()
  const { workflow, guardState, overview, notes, addObject, updateObjectIdentity, retryNote, refreshWorkflow, completeStep } = useDuringWorkflow(orderId)
  const isOnline = useOnlineStatus()
  const [completeError, setCompleteError] = useState<string | null>(null)
  const [addObjectSheetOpen, setAddObjectSheetOpen] = useState(false)
  const completionBlockers = buildCompletionBlockerMessages(overview, t)
  const objectCatalog = useWarehouseDeliveryObjectCatalog()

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

  return (
    <PwaScreenScaffold testId="pwa-during-workflow-page" contentMaxWidth="xl">
        <Card className="space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.during.page.eyebrow')}</p>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('workflow.during.page.title')}</h1>
          </div>
          <p className="text-sm leading-6 text-muted">{t('workflow.during.page.description')}</p>
        </Card>

        <Button
          testId="pwa-during-add-object"
          variant="secondary"
          size="lg"
          leftIcon={<CirclePlus className="h-5 w-5" />}
          onClick={() => setAddObjectSheetOpen(true)}
        >
          {t('workflow.during.page.addObject')}
        </Button>
        {addObjectSheetOpen ? (
          <PwaBottomSheet testId="pwa-during-add-object-sheet" labelledBy="during-add-object-title">
            <DuringAddObjectSheet
              catalogItems={objectCatalog.items}
              catalogStatus={objectCatalog.status}
              onCancel={() => setAddObjectSheetOpen(false)}
              onSubmit={async (name) => {
                const objectId = addObject()
                await updateObjectIdentity(objectId, {
                  name,
                  isClientWarehouse: false,
                  isMissingOnStore: false,
                })
                setAddObjectSheetOpen(false)
                navigate(buildDuringWorkflowObjectPath(orderId, objectId))
              }}
            />
          </PwaBottomSheet>
        ) : null}

        <Button
          testId="pwa-during-add-note"
          variant="secondary"
          size="lg"
          leftIcon={<FileText className="h-5 w-5" />}
          onClick={() => navigate(buildDuringWorkflowNotePath(orderId))}
        >
          {t('workflow.during.page.addNote')}
        </Button>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{t('workflow.during.page.todoTitle')}</h2>
            <Badge tone="warning">{overview.todoItems.length + (overview.croRow && !overview.croRow.done ? 1 : 0)}</Badge>
          </div>
          <div className="space-y-3">
            {overview.todoItems.map((item) => (
              <DuringRow
                key={item.objectId}
                testId={`pwa-during-object-${item.objectId}`}
                label={item.name}
                badge={item.badge}
                onClick={() => navigate(buildDuringWorkflowObjectPath(orderId, item.objectId))}
              />
            ))}
            {overview.croRow && !overview.croRow.done ? (
              <DuringRow
                testId="pwa-during-cro-card"
                label={overview.croRow.label}
                badge={overview.croRow.badge}
                onClick={() => navigate(buildDuringWorkflowCroPath(orderId))}
              />
            ) : null}
            {overview.todoItems.length === 0 && (!overview.croRow || overview.croRow.done) ? (
              <Callout tone="success">{t('workflow.during.page.allReady')}</Callout>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{t('workflow.during.page.readyTitle')}</h2>
            <Badge tone="success">{overview.doneItems.length + (overview.croRow?.done ? 1 : 0)}</Badge>
          </div>
          <div className="space-y-3">
            {overview.doneItems.map((item) => (
              <DuringRow
                key={item.objectId}
                testId={`pwa-during-object-${item.objectId}`}
                label={item.name}
                badge={item.badge}
                onClick={() => navigate(buildDuringWorkflowObjectPath(orderId, item.objectId))}
              />
            ))}
            {overview.croRow?.done ? (
              <DuringRow
                testId="pwa-during-cro-card"
                label={overview.croRow.label}
                badge={overview.croRow.badge}
                onClick={() => navigate(buildDuringWorkflowCroPath(orderId))}
              />
            ) : null}
          </div>
        </section>

        <section data-testid="pwa-during-notes-section" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{t('workflow.during.notes.title')}</h2>
            <Badge variant="muted">{notes.length}</Badge>
          </div>
          <div className="space-y-3">
            {notes.length === 0 ? (
              <Card className="text-sm text-muted">{t('workflow.during.notes.empty')}</Card>
            ) : null}
            {notes.map((note) => (
              <Card key={note.noteId} className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Badge variant={getNoteStatusVariant(note.syncState)}>
                    {getNoteStatusLabel(note.syncState, t)}
                  </Badge>
                  <span className="text-xs text-muted">
                    {new Date(note.createdAt).toLocaleString(localeForLanguage(language))}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-ink">{note.body}</p>
                {note.syncState === 'error' ? (
                  <div className="space-y-2">
                    {note.syncError ? <p className="ui-text-danger text-xs">{note.syncError}</p> : null}
                    {note.mutationId ? (
                      <Button
                        testId={`pwa-during-note-retry-${note.mutationId}`}
                        variant="secondary"
                        size="sm"
                        onClick={() => void retryNote(note.mutationId!)}
                      >
                        {t('workflow.during.notes.retry')}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </section>

        {completeError ? (
          <Callout tone="danger" role="alert">
            {completeError}
          </Callout>
        ) : null}

        {!overview.canComplete && completionBlockers.length > 0 ? (
          <div data-testid="pwa-during-completion-blocker">
            <Callout tone="warning">
              <ul className="grid gap-1">
                {completionBlockers.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
              {overview.croRow && !overview.croRow.done ? (
                <div className="mt-3">
                  <Button
                    testId="pwa-during-cro-blocker-action"
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(buildDuringWorkflowCroPath(orderId))}
                  >
                    {t('workflow.during.page.blockers.croAction')}
                  </Button>
                </div>
              ) : null}
            </Callout>
          </div>
        ) : null}

        {overview.canComplete && !isOnline ? (
          <Callout tone="warning" testId="pwa-during-complete-offline-hint">
            {t('workflow.during.page.completeOfflineHint')}
          </Callout>
        ) : null}

        <Button
          testId="pwa-during-complete"
          size="lg"
          disabled={!overview.canComplete || !isOnline}
          onClick={() => void completeStep()
            .then(() => {
              setCompleteError(null)
              navigate(`/tasks/${orderId}`)
            })
            .catch((error: unknown) => {
              const message = error instanceof Error && error.message && error.message !== 'Network error'
                ? error.message
                : t('workflow.during.page.completeError')
              setCompleteError(message)
            })}
        >
          {t('workflow.during.page.complete')}
        </Button>
    </PwaScreenScaffold>
  )
}
