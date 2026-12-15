import {
  Badge as SharedBadge,
} from '@remodul/ui-web'
import type {
  BadgeSize,
  UiTone,
  BadgeVariant as SharedBadgeVariant,
} from '@remodul/ui-web'
import type React from 'react'
import { cn } from '../../lib/utils'

export type BadgeVariant = SharedBadgeVariant | 'accent'

type FrontendBadgeVariant = BadgeVariant

interface FrontendBadgeBaseProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: BadgeSize
  children: React.ReactNode
  className?: string
  testId?: string
  isPdfMode?: boolean
}

type BadgeToneProps = FrontendBadgeBaseProps & {
  tone: UiTone
  variant?: never
}

type BadgeVariantProps = FrontendBadgeBaseProps & {
  variant?: FrontendBadgeVariant
  tone?: never
}

export type BadgeProps = BadgeToneProps | BadgeVariantProps

type FrontendBadgeSelection =
  | { kind: 'tone'; tone: UiTone; contractError?: undefined }
  | { kind: 'variant'; variant: FrontendBadgeVariant; contractError?: undefined }
  | { kind: 'invalid'; tone: UiTone; variant: FrontendBadgeVariant; contractError: 'tone-and-variant' }

const pdfVariantStyles: Record<FrontendBadgeVariant, string> = {
  default: 'pdf-chip-muted',
  success: 'pdf-tone-success',
  warning: 'pdf-tone-warning',
  danger: 'pdf-tone-danger',
  info: 'pdf-tone-info',
  muted: 'pdf-chip-muted',
  brand: 'pdf-tone-brand',
  accent: 'pdf-tone-accent',
  outline: 'pdf-chip-muted',
}

const toneToPdfVariant: Record<UiTone, FrontendBadgeVariant> = {
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  muted: 'muted',
  brand: 'brand',
  accent: 'accent',
}

const sizeStyles: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-0.5 text-xs',
  lg: 'px-2.5 py-1 text-sm',
}

function normalizeFrontendBadgeSelection(
  tone: UiTone | undefined,
  variant: FrontendBadgeVariant | undefined,
): FrontendBadgeSelection {
  if (tone && variant) {
    return { kind: 'invalid', tone, variant, contractError: 'tone-and-variant' }
  }

  if (tone) {
    return { kind: 'tone', tone }
  }

  return { kind: 'variant', variant: variant ?? 'default' }
}

type FrontendBadgeRenderInput = FrontendBadgeBaseProps & {
  tone?: UiTone
  variant?: FrontendBadgeVariant
}

export function Badge({
  size = 'md',
  children,
  className,
  isPdfMode = false,
  testId,
  tone,
  variant,
  ...props
}: BadgeProps & FrontendBadgeRenderInput) {
  const selection = normalizeFrontendBadgeSelection(tone, variant)
  const effectivePdfVariant =
    selection.kind === 'variant'
      ? selection.variant
      : toneToPdfVariant[selection.tone]

  if (isPdfMode) {
    return (
      <span
        data-testid={testId}
        data-contract-error={selection.contractError}
        className={cn(
          'inline-flex items-center justify-center rounded-full border font-medium whitespace-nowrap',
          sizeStyles[size],
          pdfVariantStyles[effectivePdfVariant],
          className,
        )}
        {...props}
      >
        {children}
      </span>
    )
  }

  const sharedBadgeProps =
    selection.kind === 'variant'
      ? selection.variant === 'accent'
        ? ({ tone: 'accent' } as const)
        : ({ variant: selection.variant as SharedBadgeVariant } as const)
      : ({ tone: selection.tone } as const)

  return (
    <SharedBadge
      {...sharedBadgeProps}
      size={size}
      testId={testId}
      className={className}
      {...props}
      data-contract-error={selection.contractError}
    >
      {children}
    </SharedBadge>
  )
}

export type { BadgeSize }
