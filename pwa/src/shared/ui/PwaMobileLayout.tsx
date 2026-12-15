import { Card } from '@remodul/ui-web'
import type { ReactNode } from 'react'

type PwaTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type PwaScreenTone = 'default' | 'camera'
type PwaContentMaxWidth = 'xl' | '2xl' | '3xl' | '4xl' | '5xl'

function joinClassNames(values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ')
}

function stateCardToneClassName(tone: PwaTone) {
  switch (tone) {
    case 'success':
      return 'border-success-border bg-success-surface'
    case 'warning':
      return 'border-warning-border bg-warning-surface'
    case 'danger':
      return 'border-danger-border bg-danger-surface'
    case 'info':
      return 'border-info-border bg-info-surface'
    default:
      return 'border-border bg-surface'
  }
}

function screenToneClassName(tone: PwaScreenTone) {
  if (tone === 'camera') {
    return 'min-h-[calc(100dvh-var(--pwa-shell-header-height,0px))] bg-[#05070b] px-4 py-6 text-white'
  }

  return 'min-h-[calc(100dvh-var(--pwa-shell-header-height,0px))] bg-surface-2 px-4 py-5 text-ink sm:px-6 sm:py-6'
}

function contentMaxWidthClassName(maxWidth: PwaContentMaxWidth) {
  switch (maxWidth) {
    case 'xl':
      return 'max-w-xl'
    case '2xl':
      return 'max-w-2xl'
    case '4xl':
      return 'max-w-4xl'
    case '5xl':
      return 'max-w-5xl'
    default:
      return 'max-w-3xl'
  }
}

function workflowHeroClassName(tone: PwaScreenTone) {
  if (tone === 'camera') {
    return 'space-y-3 rounded-surface border border-white/10 bg-white/5 p-5 text-white'
  }

  return 'space-y-3 rounded-surface border border-border bg-surface p-5 text-ink'
}

export function PwaScreenScaffold({
  children,
  testId,
  className,
  contentClassName,
  bottomPadding = 'default',
  tone = 'default',
  contentMaxWidth = '3xl',
}: {
  children: ReactNode
  testId?: string
  className?: string
  contentClassName?: string
  bottomPadding?: 'default' | 'action-bar'
  tone?: PwaScreenTone
  contentMaxWidth?: PwaContentMaxWidth
}) {
  return (
    <main
      data-testid={testId}
      className={joinClassNames([
        screenToneClassName(tone),
        bottomPadding === 'action-bar' ? 'pb-36' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom))]',
        className,
      ])}
    >
      <div className={joinClassNames(['mx-auto flex w-full flex-col gap-4', contentMaxWidthClassName(contentMaxWidth), contentClassName])}>
        {children}
      </div>
    </main>
  )
}

export function PwaStateCard({
  title,
  body,
  action,
  icon,
  tone = 'neutral',
  testId,
}: {
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
  icon?: ReactNode
  tone?: PwaTone
  testId?: string
}) {
  return (
    <Card testId={testId} className={joinClassNames(['space-y-4 text-center', stateCardToneClassName(tone)])}>
      {icon ? <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-current/10">{icon}</div> : null}
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-ink">{title}</h1>
        {body ? <p className="text-sm leading-6 text-muted">{body}</p> : null}
      </div>
      {action ? <div className="flex justify-center">{action}</div> : null}
    </Card>
  )
}

export function PwaBottomActionBar({
  children,
  testId,
  className,
  contentClassName,
  contentMaxWidth = '3xl',
}: {
  children: ReactNode
  testId?: string
  className?: string
  contentClassName?: string
  contentMaxWidth?: PwaContentMaxWidth
}) {
  return (
    <div
      data-testid={testId}
      className={joinClassNames([
        'fixed inset-x-0 bottom-0 z-20 border-t border-border/80 bg-surface/96 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur',
        className,
      ])}
    >
      <div className={joinClassNames(['mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end', contentMaxWidthClassName(contentMaxWidth), contentClassName])}>
        {children}
      </div>
    </div>
  )
}

export function PwaBottomSheet({
  children,
  testId,
  labelledBy,
  contentMaxWidth = 'xl',
}: {
  children: ReactNode
  testId?: string
  labelledBy?: string
  contentMaxWidth?: PwaContentMaxWidth
}) {
  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      className="fixed inset-x-0 bottom-0 z-50 rounded-t-[1.25rem] border border-border bg-app p-4 shadow-xl"
    >
      <div className={joinClassNames(['mx-auto', contentMaxWidthClassName(contentMaxWidth)])}>
        {children}
      </div>
    </div>
  )
}

export function PwaWorkflowStepLayout({
  title,
  body,
  badge,
  children,
  primaryAction,
  secondaryAction,
  testId,
  tone = 'default',
  contentMaxWidth = '3xl',
}: {
  title: ReactNode
  body?: ReactNode
  badge?: ReactNode
  children?: ReactNode
  primaryAction?: ReactNode
  secondaryAction?: ReactNode
  testId?: string
  tone?: PwaScreenTone
  contentMaxWidth?: PwaContentMaxWidth
}) {
  return (
    <PwaScreenScaffold
      testId={testId}
      tone={tone}
      contentMaxWidth={contentMaxWidth}
      bottomPadding={primaryAction || secondaryAction ? 'action-bar' : 'default'}
    >
      <section className={workflowHeroClassName(tone)}>
        {badge ? <div>{badge}</div> : null}
        <div className="space-y-2">
          <h1 className={joinClassNames(['text-2xl font-semibold tracking-tight', tone === 'camera' ? 'text-white' : 'text-ink'])}>{title}</h1>
          {body ? <p className={joinClassNames(['text-sm leading-6', tone === 'camera' ? 'text-white/70' : 'text-muted'])}>{body}</p> : null}
        </div>
      </section>
      {children}
      {primaryAction || secondaryAction ? (
        <PwaBottomActionBar contentMaxWidth={contentMaxWidth}>
          {secondaryAction}
          {primaryAction}
        </PwaBottomActionBar>
      ) : null}
    </PwaScreenScaffold>
  )
}

export function PwaPhotoStepLayout({
  title,
  body,
  children,
  primaryAction,
  secondaryAction,
  cancelAction,
  testId,
  tone = 'default',
  contentMaxWidth = '3xl',
}: {
  title?: ReactNode
  body?: ReactNode
  children: ReactNode
  primaryAction?: ReactNode
  secondaryAction?: ReactNode
  cancelAction?: ReactNode
  testId?: string
  tone?: PwaScreenTone
  contentMaxWidth?: PwaContentMaxWidth
}) {
  const hasActions = Boolean(primaryAction || secondaryAction)

  return (
    <PwaScreenScaffold
      testId={testId}
      tone={tone}
      contentMaxWidth={contentMaxWidth}
      bottomPadding={hasActions ? 'action-bar' : 'default'}
    >
      {title || body ? (
        <section className={workflowHeroClassName(tone)}>
          <div className="space-y-2">
            {title ? (
              <h1 className={joinClassNames(['text-2xl font-semibold tracking-tight', tone === 'camera' ? 'text-white' : 'text-ink'])}>
                {title}
              </h1>
            ) : null}
            {body ? <p className={joinClassNames(['text-sm leading-6', tone === 'camera' ? 'text-white/70' : 'text-muted'])}>{body}</p> : null}
          </div>
        </section>
      ) : null}
      {cancelAction ? <div className="flex">{cancelAction}</div> : null}
      {children}
      {hasActions ? (
        <PwaBottomActionBar contentMaxWidth={contentMaxWidth}>
          {secondaryAction}
          {primaryAction}
        </PwaBottomActionBar>
      ) : null}
    </PwaScreenScaffold>
  )
}
