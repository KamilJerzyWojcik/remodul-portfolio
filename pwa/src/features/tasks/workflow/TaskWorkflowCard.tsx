import { Badge, Card } from '@remodul/ui-web'
import { CheckCircle2, Clock3, LockKeyhole, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { buildTaskWorkflowCardCopy, type TaskWorkflowCardCopy } from './workflowCopy'
import type { TaskWorkflowPresentation } from './workflowTypes'

type WorkflowBadgeTone = 'danger' | 'success' | 'warning' | 'info' | 'brand' | 'muted' | 'accent'

function getStatusToneClasses(tone: TaskWorkflowPresentation['statusTone']): WorkflowBadgeTone {
  if (tone === 'warning') {
    return 'warning'
  }
  if (tone === 'waiting') {
    return 'info'
  }
  if (tone === 'done') {
    return 'success'
  }

  return 'brand'
}

function getStepIcon(status: TaskWorkflowPresentation['steps'][number]['status']) {
  if (status === 'done') {
    return <CheckCircle2 className="h-4 w-4" />
  }
  if (status === 'waiting') {
    return <Clock3 className="h-4 w-4" />
  }
  if (status === 'locked') {
    return <LockKeyhole className="h-4 w-4" />
  }

  return <Clock3 className="h-4 w-4" />
}

function getSyncToneClasses(tone: TaskWorkflowPresentation['syncStatusTone']): WorkflowBadgeTone {
  if (tone === 'syncing') {
    return 'info'
  }
  if (tone === 'synced') {
    return 'success'
  }
  if (tone === 'error') {
    return 'danger'
  }
  if (tone === 'queued') {
    return 'warning'
  }

  return 'muted'
}

function getStepMeta(status: TaskWorkflowPresentation['steps'][number]['status'], copy: TaskWorkflowCardCopy): string {
  if (status === 'done') {
    return copy.stepMeta.done
  }
  if (status === 'waiting') {
    return copy.stepMeta.waiting
  }
  if (status === 'locked') {
    return copy.stepMeta.locked
  }

  return copy.stepMeta.current
}

export function TaskWorkflowCard({
  presentation,
  previewUrls,
  showAction = true,
  showPhotos = true,
  showOnlyCurrentStep = false,
  cardNavigation = false,
  navigationHref,
}: {
  presentation: TaskWorkflowPresentation
  previewUrls?: Record<string, string>
  showAction?: boolean
  showPhotos?: boolean
  showOnlyCurrentStep?: boolean
  cardNavigation?: boolean
  navigationHref?: string
}) {
  const { t } = useI18n()
  const copy = useMemo(() => buildTaskWorkflowCardCopy({ t }), [t])
  const fallbackVisibleStep = presentation.steps[presentation.steps.length - 1]
  const visibleSteps = showOnlyCurrentStep
    ? [presentation.steps.find((step) => step.status === 'current' || step.status === 'waiting') ?? fallbackVisibleStep].filter(Boolean)
    : presentation.steps
  const cardClassName = [
    'overflow-hidden border border-border bg-surface text-ink shadow-subtle',
    'bg-[radial-gradient(circle_at_top_left,var(--gradient-primary-soft),transparent_38%),radial-gradient(circle_at_bottom_right,var(--gradient-accent-soft),transparent_28%)]',
    cardNavigation && !presentation.ctaDisabled
      ? 'transition hover:border-primary/30 hover:shadow-md active:scale-[0.99]'
      : '',
  ].join(' ').trim()
  const cta = presentation.ctaDisabled ? (
    <button
      data-testid="pwa-task-workflow-action"
      type="button"
      disabled
      className="ui-focus-ring min-h-14 w-full rounded-[1.4rem] border border-border bg-surface-2 px-4 py-3 text-base font-semibold text-muted"
    >
      {presentation.ctaLabel}
    </button>
  ) : (
    <Link
      data-testid="pwa-task-workflow-action"
      to={presentation.ctaHref}
      className="ui-focus-ring inline-flex min-h-14 w-full items-center justify-center rounded-[1.4rem] bg-primary px-4 py-3 text-base font-semibold text-white transition hover:brightness-105 active:brightness-95"
    >
      {presentation.ctaLabel}
    </Link>
  )

  const content = (
    <Card noPadding className={cardClassName}>
      <div className="space-y-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">{copy.eyebrow}</p>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">{presentation.statusLabel}</h2>
              <Badge tone={getStatusToneClasses(presentation.statusTone)} className="px-3 py-1 text-xs font-semibold">
                {presentation.progressLabel}
              </Badge>
              {presentation.syncStatusLabel ? (
                <Badge tone={getSyncToneClasses(presentation.syncStatusTone)} className="px-3 py-1 text-xs font-semibold">
                  {presentation.syncStatusLabel}
                </Badge>
              ) : null}
            </div>
            <p className="max-w-[32rem] text-sm leading-6 text-muted">{presentation.helperText}</p>
          </div>
        </div>

        {presentation.decisionNote ? (
          <div className="tone-alert tone-warning rounded-[1.2rem] border px-4 py-3 text-sm">
            <div className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{presentation.decisionNote}</p>
            </div>
          </div>
        ) : null}

        <div className={showOnlyCurrentStep ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-3 gap-2'}>
          {visibleSteps.map((step) => (
            <div
              key={step.id}
              data-testid="pwa-task-workflow-step"
              className={[
                'rounded-[1.1rem] border px-3 py-3',
                step.status === 'current'
                  ? 'border-primary/25 bg-primary/10 text-ink'
                  : step.status === 'done'
                    ? 'border-success-border bg-success-surface text-success-ink'
                    : step.status === 'waiting'
                      ? 'border-info-border bg-info-surface text-info-ink'
                      : 'border-border bg-surface-2 text-muted',
              ].join(' ')}
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
                {getStepIcon(step.status)}
                {getStepMeta(step.status, copy)}
              </div>
              <p className="mt-2 text-sm font-medium">{step.label}</p>
            </div>
          ))}
        </div>

        {showPhotos && presentation.activePhotos.length > 0 ? (
          <div className="grid grid-cols-3 gap-2">
            {presentation.activePhotos.map((photo) => {
              const src = previewUrls?.[photo.mediaId] ?? ''
              return (
                <div
                  key={photo.mediaId}
                  data-testid="pwa-task-workflow-thumb"
                  className="overflow-hidden rounded-[1.1rem] border border-border bg-surface-2"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={photo.alt}
                      className="h-24 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center px-3 text-center text-xs text-muted">{photo.alt}</div>
                  )}
                </div>
              )
            })}
          </div>
        ) : null}

        {showAction ? cta : null}
      </div>
    </Card>
  )

  if (cardNavigation && !presentation.ctaDisabled) {
    return (
      <Link data-testid="pwa-task-workflow-card" to={navigationHref ?? presentation.ctaHref} className="block">
        {content}
      </Link>
    )
  }

  return <div data-testid="pwa-task-workflow-card">{content}</div>
}
