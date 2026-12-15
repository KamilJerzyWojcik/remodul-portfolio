import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle, Info, AlertCircle } from 'lucide-react'
import { Badge, Callout } from '@remodul/ui-web'
import type { UiTone } from '@remodul/ui-web'

export type StepTone = 'info' | 'warn' | 'success' | 'danger' | 'muted'

function toUiTone(tone: StepTone): UiTone {
  switch (tone) {
    case 'warn':
      return 'warning'
    case 'success':
      return 'success'
    case 'danger':
      return 'danger'
    case 'muted':
      return 'muted'
    default:
      return 'info'
  }
}

export function StepCard({
  testId,
  title,
  description,
  tone = 'info',
  icon,
  children,
}: {
  testId: string
  title: string
  description: string
  tone?: StepTone
  icon?: 'warning' | 'success' | 'info' | 'danger' | 'none'
  children?: ReactNode
}) {
  const uiTone = toUiTone(tone)
  const effectiveIcon = icon ?? (tone === 'warn' ? 'warning' : tone === 'success' ? 'success' : tone === 'danger' ? 'danger' : 'info')

  const IconComponent = {
    warning: AlertTriangle,
    success: CheckCircle,
    info: Info,
    danger: AlertCircle,
    none: null,
  }[effectiveIcon]

  return (
    <Callout testId={testId} tone={uiTone} className="flex items-start gap-3">
      {IconComponent && (
        <span className="mt-0.5 shrink-0">
          <IconComponent className="h-4 w-4" />
        </span>
      )}
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide">{title}</div>
        <div className="mt-1 text-sm leading-relaxed">{description}</div>
        {children ? <div className="mt-2">{children}</div> : null}
      </div>
    </Callout>
  )
}

/**
 * StepCardCompact - Smaller version for inline alerts
 */
export function StepCardCompact({
  testId,
  message,
  tone = 'info',
}: {
  testId: string
  message: string
  tone?: StepTone
}) {
  const IconComponent = {
    info: Info,
    warn: AlertTriangle,
    success: CheckCircle,
    danger: AlertCircle,
    muted: Info,
  }[tone]

  return (
    <Badge testId={testId} tone={toUiTone(tone)} className="gap-1.5">
      <IconComponent className="h-3.5 w-3.5" />
      <span className="text-xs font-medium">{message}</span>
    </Badge>
  )
}
