import React from 'react'
import { cn } from '../../lib/utils'
import { TrendingUp, TrendingDown, Minus, AlertCircle } from 'lucide-react'

export type KpiTone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted'
export type KpiSize = 'sm' | 'md' | 'lg'

export interface KpiCardProps {
  /** Label above the value */
  label: string
  /** The main value to display */
  value: string | number
  /** Optional icon on the left */
  icon?: React.ReactNode
  /** Color tone */
  tone?: KpiTone
  /** Size variant */
  size?: KpiSize
  /** Trend indicator: positive, negative, or neutral */
  trend?: 'up' | 'down' | 'neutral'
  /** Trend value (e.g. "+5", "-2%") */
  trendValue?: string
  /** Show alert indicator */
  hasAlert?: boolean
  /** Click handler */
  onClick?: () => void
  /** Additional class names */
  className?: string
  testId?: string
}

const toneStyles: Record<KpiTone, { card: string; value: string; trend: string }> = {
  default: {
    card: 'border-slate-200 bg-white shadow-sm dark:border-border dark:bg-surface',
    value: 'text-slate-900 dark:text-ink',
    trend: 'text-slate-500 dark:text-muted',
  },
  success: {
    card: 'border-green-500 bg-green-50 shadow-sm dark:border-green-500/40 dark:bg-green-500/15',
    value: 'text-green-800 dark:text-green-300',
    trend: 'text-green-700 dark:text-green-400',
  },
  warning: {
    card: 'border-amber-500 bg-amber-50 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15',
    value: 'text-amber-800 dark:text-amber-300',
    trend: 'text-amber-700 dark:text-amber-400',
  },
  danger: {
    card: 'border-red-500 bg-red-50 shadow-sm dark:border-red-500/40 dark:bg-red-500/15',
    value: 'text-red-800 dark:text-red-300',
    trend: 'text-red-700 dark:text-red-400',
  },
  info: {
    card: 'border-blue-500 bg-blue-50 shadow-sm dark:border-blue-500/40 dark:bg-blue-500/15',
    value: 'text-blue-800 dark:text-blue-300',
    trend: 'text-blue-700 dark:text-blue-400',
  },
  muted: {
    card: 'border-slate-300 bg-slate-50 dark:border-border dark:bg-surface-2',
    value: 'text-slate-600 dark:text-muted',
    trend: 'text-slate-500 dark:text-muted/70',
  },
}

const sizeStyles: Record<KpiSize, { card: string; label: string; value: string; icon: string }> = {
  sm: {
    card: 'p-3',
    label: 'text-[10px] uppercase tracking-wider',
    value: 'text-xl font-bold',
    icon: 'h-4 w-4',
  },
  md: {
    card: 'p-4',
    label: 'text-xs uppercase tracking-wider',
    value: 'text-2xl font-bold',
    icon: 'h-5 w-5',
  },
  lg: {
    card: 'p-5',
    label: 'text-sm uppercase tracking-wider',
    value: 'text-3xl font-bold',
    icon: 'h-6 w-6',
  },
}

export function KpiCard({
  label,
  value,
  icon,
  tone = 'default',
  size = 'md',
  trend,
  trendValue,
  hasAlert,
  onClick,
  className,
  testId,
}: KpiCardProps) {
  const toneStyle = toneStyles[tone]
  const sizeStyle = sizeStyles[size]

  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus

  const content = (
    <>
      {/* Header with icon and label */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon && (
            <span className={cn('shrink-0 text-muted', sizeStyle.icon)}>
              {icon}
            </span>
          )}
          <span className={cn('font-medium text-muted', sizeStyle.label)}>{label}</span>
        </div>
        {hasAlert && (
          <AlertCircle className="h-4 w-4 text-amber-500 dark:text-amber-400" />
        )}
      </div>

      {/* Value */}
      <div className={cn('mt-2', toneStyle.value, sizeStyle.value)}>{value}</div>

      {/* Trend */}
      {(trend || trendValue) && (
        <div className={cn('mt-1 flex items-center gap-1 text-xs', toneStyle.trend)}>
          {trend && <TrendIcon className="h-3 w-3" />}
          {trendValue && <span>{trendValue}</span>}
        </div>
      )}
    </>
  )

  const cardClasses = cn(
    'rounded-control border transition-all',
    sizeStyle.card,
    toneStyle.card,
    onClick && 'cursor-pointer hover:border-primary/40 hover:shadow-sm active:scale-[0.99]',
    className
  )

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        className={cn(cardClasses, 'text-left w-full')}
      >
        {content}
      </button>
    )
  }

  return (
    <div data-testid={testId} className={cardClasses}>
      {content}
    </div>
  )
}

/**
 * KPI Strip - horizontal row of KPI cards
 */
export interface KpiStripProps {
  children: React.ReactNode
  className?: string
}

export function KpiStrip({ children, className }: KpiStripProps) {
  return (
    <div className={cn('grid gap-3', className)} style={{ gridTemplateColumns: `repeat(auto-fit, minmax(140px, 1fr))` }}>
      {children}
    </div>
  )
}

/**
 * Compact KPI for inline usage
 */
export interface CompactKpiProps {
  label: string
  value: string | number
  tone?: KpiTone
  className?: string
}

export function CompactKpi({ label, value, tone = 'default', className }: CompactKpiProps) {
  const toneStyle = toneStyles[tone]

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-control border px-3 py-1.5',
        toneStyle.card,
        className
      )}
    >
      <span className="text-xs font-medium text-muted">{label}</span>
      <span className={cn('text-sm font-bold', toneStyle.value)}>{value}</span>
    </div>
  )
}
