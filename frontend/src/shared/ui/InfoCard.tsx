import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

export type InfoCardVariant = 'default' | 'highlight' | 'success' | 'warning' | 'danger' | 'muted'

export interface InfoCardProps {
  label: string
  value: ReactNode
  icon?: ReactNode
  variant?: InfoCardVariant
  /** Show as inline badge instead of card */
  inline?: boolean
  /** Additional content below value */
  footer?: ReactNode
  className?: string
  testId?: string
}

const variantStyles: Record<InfoCardVariant, {
  container: string
  label: string
  value: string
}> = {
  default: {
    container: 'border-border bg-surface',
    label: 'text-muted',
    value: 'text-ink',
  },
  highlight: {
    container: 'border-primary/30 bg-primary/5',
    label: 'text-primary/70',
    value: 'text-primary',
  },
  success: {
    container: 'border-success-border bg-success-surface',
    label: 'text-success-accent',
    value: 'text-success-ink',
  },
  warning: {
    container: 'border-warning-border bg-warning-surface',
    label: 'text-warning-muted',
    value: 'text-warning-ink',
  },
  danger: {
    container: 'border-red-500/30 bg-red-500/5',
    label: 'text-red-500/70',
    value: 'text-red-600 dark:text-red-400',
  },
  muted: {
    container: 'border-border bg-surface-2',
    label: 'text-muted/70',
    value: 'text-muted',
  },
}

/**
 * InfoCard - Display key-value information with visual hierarchy
 */
export function InfoCard({
  label,
  value,
  icon,
  variant = 'default',
  inline = false,
  footer,
  className,
  testId,
}: InfoCardProps) {
  const styles = variantStyles[variant]

  if (inline) {
    return (
      <div
        data-testid={testId}
        className={cn(
          'inline-flex items-center gap-2 rounded-control border px-3 py-2',
          styles.container,
          className
        )}
      >
        {icon && <span className={styles.label}>{icon}</span>}
        <span className={cn('text-xs font-medium uppercase tracking-wider', styles.label)}>
          {label}
        </span>
        <span className={cn('text-sm font-semibold', styles.value)}>{value}</span>
      </div>
    )
  }

  return (
    <div
      data-testid={testId}
      className={cn(
        'rounded-control border p-4',
        styles.container,
        className
      )}
    >
      <div className="flex items-start gap-3">
        {icon && (
          <div className={cn('mt-0.5 shrink-0', styles.label)}>
            {icon}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className={cn('text-[11px] font-semibold uppercase tracking-wider', styles.label)}>
            {label}
          </p>
          <p className={cn('mt-1 text-base font-semibold', styles.value)}>
            {value}
          </p>
          {footer && <div className="mt-2">{footer}</div>}
        </div>
      </div>
    </div>
  )
}

/**
 * InfoCardGrid - Layout helper for multiple InfoCards
 */
export function InfoCardGrid({
  children,
  columns = 3,
  className,
}: {
  children: ReactNode
  columns?: 1 | 2 | 3 | 4
  className?: string
}) {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  }[columns]

  return (
    <div className={cn('grid gap-3', gridCols, className)}>
      {children}
    </div>
  )
}

/**
 * InfoCardRow - Horizontal layout for inline cards
 */
export function InfoCardRow({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {children}
    </div>
  )
}

/**
 * InfoCardSection - Group of related info with header
 */
export function InfoCardSection({
  title,
  description,
  children,
  action,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-4', className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {description && (
            <p className="mt-1 text-sm text-muted">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}
