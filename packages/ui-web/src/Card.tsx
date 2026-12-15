import React from 'react'
import type { UiTone } from './tone.js'
import { getToneClassName } from './tone.js'
import { cn } from './utils.js'

export type CardVariant = 'default' | 'elevated' | 'outlined' | 'ghost'

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  tone?: UiTone
  noPadding?: boolean
  testId?: string
  children?: React.ReactNode
}

const variantStyles: Record<CardVariant, string> = {
  default: 'border border-border bg-surface shadow-subtle',
  elevated: 'border border-border bg-surface shadow-md',
  outlined: 'border border-border bg-transparent',
  ghost: 'bg-surface-2',
}

const tonedVariantStyles: Record<CardVariant, string> = {
  default: 'border shadow-subtle',
  elevated: 'border shadow-md',
  outlined: 'border',
  ghost: 'border',
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, variant = 'default', tone, noPadding, testId, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      data-testid={testId}
      className={cn(
        'rounded-surface',
        tone ? tonedVariantStyles[variant] : variantStyles[variant],
        tone && getToneClassName(tone),
        tone && 'tone-card',
        !noPadding && 'p-6',
        className,
      )}
      {...props}
    />
  )
})

export interface CardHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}

export const CardHeader = React.forwardRef<HTMLDivElement, CardHeaderProps>(function CardHeader(
  { className, title, description, action, children, ...props },
  ref,
) {
  return (
    <div ref={ref} className={cn('flex items-start justify-between gap-4', className)} {...props}>
      {title || description ? (
        <div className="space-y-1">
          {title ? <h3 className="text-lg font-semibold leading-none tracking-tight text-ink">{title}</h3> : null}
          {description ? <p className="text-sm text-muted">{description}</p> : null}
        </div>
      ) : (
        children
      )}
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
})

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  function CardContent({ className, ...props }, ref) {
    return <div ref={ref} className={cn('pt-0', className)} {...props} />
  },
)

export const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  function CardFooter({ className, ...props }, ref) {
    return <div ref={ref} className={cn('flex items-center gap-2 pt-4', className)} {...props} />
  },
)

export interface ClickableCardProps extends CardProps {
  onClick?: () => void
  href?: string
}

export const ClickableCard = React.forwardRef<HTMLDivElement, ClickableCardProps>(
  function ClickableCard({ className, onClick, href, ...props }, ref) {
    const clickableStyles =
      'cursor-pointer transition-all hover:border-primary/30 hover:shadow-md active:scale-[0.99]'

    if (href) {
      return (
        <a href={href} className="block">
          <Card ref={ref} className={cn(clickableStyles, className)} {...props} />
        </a>
      )
    }

    return (
      <Card
        ref={ref}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onClick?.()
          }
        }}
        className={cn(clickableStyles, className)}
        {...props}
      />
    )
  },
)
