import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { Check, Circle, AlertCircle } from 'lucide-react'

// =============================================================================
// TYPES
// =============================================================================

export type ChecklistItemStatus = 'completed' | 'current' | 'pending' | 'error' | 'optional'

export interface ChecklistItem {
  id: string
  label: string
  description?: string
  status: ChecklistItemStatus
  /** Custom icon (overrides default based on status) */
  icon?: ReactNode
  /** Action to perform when clicked */
  onClick?: () => void
  /** Whether item is clickable */
  clickable?: boolean
}

export interface ProgressChecklistProps {
  items: ChecklistItem[]
  /** Show progress bar at top */
  showProgressBar?: boolean
  /** Title for the checklist */
  title?: string
  /** Subtitle or description */
  subtitle?: string
  /** Additional className */
  className?: string
  /** Test ID */
  testId?: string
}

// =============================================================================
// STATUS CONFIG
// =============================================================================

const statusConfig: Record<
  ChecklistItemStatus,
  {
    icon: ReactNode
    iconBg: string
    iconColor: string
    textColor: string
    border: string
  }
> = {
  completed: {
    icon: <Check className="h-4 w-4" />,
    iconBg: 'bg-green-100 dark:bg-green-900/30',
    iconColor: 'text-green-600 dark:text-green-400',
    textColor: 'text-ink line-through opacity-60',
    border: 'border-green-200 dark:border-green-800',
  },
  current: {
    icon: <Circle className="h-4 w-4 fill-current" />,
    iconBg: 'bg-primary/10',
    iconColor: 'text-primary',
    textColor: 'text-ink font-medium',
    border: 'border-primary',
  },
  pending: {
    icon: <Circle className="h-4 w-4" />,
    iconBg: 'bg-muted/20',
    iconColor: 'text-muted',
    textColor: 'text-muted',
    border: 'border-border',
  },
  error: {
    icon: <AlertCircle className="h-4 w-4" />,
    iconBg: 'bg-red-100 dark:bg-red-900/30',
    iconColor: 'text-red-600 dark:text-red-400',
    textColor: 'text-red-600 dark:text-red-400',
    border: 'border-red-200 dark:border-red-800',
  },
  optional: {
    icon: <Circle className="h-4 w-4" strokeDasharray="4 2" />,
    iconBg: 'bg-muted/10',
    iconColor: 'text-muted/60',
    textColor: 'text-muted/80 italic',
    border: 'border-border/50',
  },
}

// =============================================================================
// PROGRESS BAR
// =============================================================================

function ProgressBar({
  completed,
  total,
  className,
}: {
  completed: number
  total: number
  className?: string
}) {
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">Postep</span>
        <span className="font-medium text-ink">
          {completed}/{total} ({percentage}%)
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted/20 overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500 ease-out',
            percentage === 100 ? 'bg-green-500' : 'bg-primary'
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  )
}

// =============================================================================
// CHECKLIST ITEM
// =============================================================================

function ChecklistItemRow({
  item,
  showConnector,
  isLast,
}: {
  item: ChecklistItem
  showConnector: boolean
  isLast: boolean
}) {
  const config = statusConfig[item.status]
  const isClickable = item.clickable && item.onClick

  const content = (
    <div className="relative flex gap-3">
      {/* Connector line and icon */}
      <div className="flex flex-col items-center">
        <div
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
            config.iconBg,
            config.border
          )}
        >
          <span className={config.iconColor}>
            {item.icon ?? config.icon}
          </span>
        </div>
        {showConnector && !isLast && (
          <div className="w-0.5 flex-1 bg-border mt-1" />
        )}
      </div>

      {/* Content */}
      <div className={cn('flex-1 pb-3', isLast && 'pb-0')}>
        <p className={cn('text-sm', config.textColor)}>{item.label}</p>
        {item.description && (
          <p className="text-xs text-muted mt-0.5">{item.description}</p>
        )}
      </div>
    </div>
  )

  if (isClickable) {
    return (
      <button
        type="button"
        onClick={item.onClick}
        className="w-full text-left hover:bg-surface2 rounded-lg p-1 -m-1 transition-colors"
      >
        {content}
      </button>
    )
  }

  return content
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function ProgressChecklist({
  items,
  showProgressBar = true,
  title,
  subtitle,
  className,
  testId = 'progress-checklist',
}: ProgressChecklistProps) {
  const requiredItems = items.filter((item) => item.status !== 'optional')
  const requiredCompleted = requiredItems.filter((item) => item.status === 'completed').length

  return (
    <div
      data-testid={testId}
      className={cn('rounded-surface border border-border bg-surface2 p-4', className)}
    >
      {/* Header */}
      {(title || subtitle) && (
        <div className="mb-4">
          {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
          {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
        </div>
      )}

      {/* Progress bar */}
      {showProgressBar && (
        <ProgressBar
          completed={requiredCompleted}
          total={requiredItems.length}
          className="mb-4"
        />
      )}

      {/* Checklist items */}
      <div className="space-y-0">
        {items.map((item, index) => (
          <ChecklistItemRow
            key={item.id}
            item={item}
            showConnector={true}
            isLast={index === items.length - 1}
          />
        ))}
      </div>
    </div>
  )
}

// =============================================================================
// SIMPLE VARIANT (horizontal pills)
// =============================================================================

export function SimpleProgressChecklist({
  items,
  className,
  testId = 'simple-progress-checklist',
}: {
  items: Array<{ id: string; label: string; completed: boolean }>
  className?: string
  testId?: string
}) {
  const completedCount = items.filter((i) => i.completed).length

  return (
    <div data-testid={testId} className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Postep</span>
        <span>{completedCount}/{items.length}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item.id}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs',
              item.completed
                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-muted/20 text-muted'
            )}
          >
            {item.completed && <Check className="h-3 w-3" />}
            {item.label}
          </span>
        ))}
      </div>
    </div>
  )
}
