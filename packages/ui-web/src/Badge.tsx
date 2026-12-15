import type React from 'react'
import type { UiTone } from './tone.js'
import { getToneClassName } from './tone.js'
import { cn } from './utils.js'

export type BadgeVariant =
  | 'default'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'muted'
  | 'brand'
  | 'outline'

export type BadgeSize = 'sm' | 'md' | 'lg'

interface BadgeBaseProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: BadgeSize
  children: React.ReactNode
  className?: string
  testId?: string
}

export type BadgeToneProps = BadgeBaseProps & {
  tone: UiTone
  variant?: never
}

export type BadgeVariantProps = BadgeBaseProps & {
  variant?: BadgeVariant
  tone?: never
}

export type BadgeProps = BadgeToneProps | BadgeVariantProps

type BadgeSelection =
  | { kind: 'tone'; tone: UiTone; contractError?: undefined }
  | { kind: 'variant'; variant: BadgeVariant; contractError?: undefined }
  | { kind: 'invalid'; tone: UiTone; variant: BadgeVariant; contractError: 'tone-and-variant' }

const variantStyles: Record<BadgeVariant, string> = {
  default: 'border-border bg-surface text-ink',
  success: 'border-success-border bg-success-surface text-success-ink',
  warning: 'border-warning-border bg-warning-surface text-warning-ink',
  danger: 'border-danger-border bg-danger-surface text-danger-ink',
  info: 'border-info-border bg-info-surface text-info-ink',
  muted: 'border-border bg-surface-2 text-muted',
  brand: 'border-primary/30 bg-primary/10 text-primary',
  outline: 'border-border bg-transparent text-ink',
}

const sizeStyles: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-0.5 text-xs',
  lg: 'px-2.5 py-1 text-sm',
}

function normalizeBadgeSelection(tone: UiTone | undefined, variant: BadgeVariant | undefined): BadgeSelection {
  if (tone && variant) {
    return { kind: 'invalid', tone, variant, contractError: 'tone-and-variant' }
  }

  if (tone) {
    return { kind: 'tone', tone }
  }

  return { kind: 'variant', variant: variant ?? 'default' }
}

type BadgeRenderInput = BadgeBaseProps & { tone?: UiTone; variant?: BadgeVariant }

export function Badge({
  size = 'md',
  children,
  className,
  testId,
  tone,
  variant,
  ...props
}: BadgeProps & BadgeRenderInput) {
  const selection = normalizeBadgeSelection(tone, variant)

  return (
    <span
      data-testid={testId}
      data-contract-error={selection.contractError}
      className={cn(
        'inline-flex items-center justify-center rounded-full border font-medium whitespace-nowrap',
        sizeStyles[size],
        selection.kind === 'variant' ? variantStyles[selection.variant] : getToneClassName(selection.tone),
        selection.kind !== 'variant' && 'tone-badge',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
