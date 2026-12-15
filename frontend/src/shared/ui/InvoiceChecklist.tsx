import React from 'react'
import { cn } from '../../lib/utils'
import { Check, X, AlertCircle, Clock, FileText } from 'lucide-react'

export type ChecklistItemStatus = 'complete' | 'incomplete' | 'warning' | 'pending' | 'optional'

export interface InvoiceChecklistItem {
  id: string
  label: string
  status: ChecklistItemStatus
  /** Optional link to fix the issue */
  actionLabel?: string
  onAction?: () => void
  /** Group this item belongs to */
  group?: string
}

export interface InvoiceChecklistProps {
  items: InvoiceChecklistItem[]
  /** Show progress bar */
  showProgress?: boolean
  /** Group items by their group property */
  grouped?: boolean
  /** Compact mode */
  compact?: boolean
  className?: string
  testId?: string
}

const statusConfig: Record<
  ChecklistItemStatus,
  { icon: React.ReactNode; bg: string; text: string; iconColor: string }
> = {
  complete: {
    icon: <Check className="h-3.5 w-3.5" />,
    bg: 'bg-green-500/10 dark:bg-green-500/15',
    text: 'text-green-700 dark:text-green-300',
    iconColor: 'text-green-600 dark:text-green-400',
  },
  incomplete: {
    icon: <X className="h-3.5 w-3.5" />,
    bg: 'bg-red-500/10 dark:bg-red-500/15',
    text: 'text-red-700 dark:text-red-300',
    iconColor: 'text-red-600 dark:text-red-400',
  },
  warning: {
    icon: <AlertCircle className="h-3.5 w-3.5" />,
    bg: 'bg-amber-500/10 dark:bg-amber-500/15',
    text: 'text-amber-700 dark:text-amber-300',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  pending: {
    icon: <Clock className="h-3.5 w-3.5" />,
    bg: 'bg-blue-500/10 dark:bg-blue-500/15',
    text: 'text-blue-700 dark:text-blue-300',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  optional: {
    icon: <FileText className="h-3.5 w-3.5" />,
    bg: 'bg-slate-500/10 dark:bg-slate-500/15',
    text: 'text-slate-600 dark:text-slate-400',
    iconColor: 'text-slate-500 dark:text-slate-400',
  },
}

export function InvoiceChecklist({
  items,
  showProgress = true,
  grouped = false,
  compact = false,
  className,
  testId,
}: InvoiceChecklistProps) {
  const completedCount = items.filter((item) => item.status === 'complete').length
  const requiredCount = items.filter((item) => item.status !== 'optional').length
  const progressPercent = requiredCount > 0 ? Math.round((completedCount / requiredCount) * 100) : 0

  // Group items if needed
  const groupedItems = grouped
    ? items.reduce(
        (acc, item) => {
          const group = item.group || 'default'
          if (!acc[group]) acc[group] = []
          acc[group].push(item)
          return acc
        },
        {} as Record<string, InvoiceChecklistItem[]>
      )
    : { default: items }

  return (
    <div data-testid={testId} className={cn('space-y-3', className)}>
      {/* Progress bar */}
      {showProgress && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted">Postep checklisty</span>
            <span className={cn('font-semibold', progressPercent === 100 ? 'text-green-600 dark:text-green-400' : 'text-ink')}>
              {completedCount}/{requiredCount} ({progressPercent}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                progressPercent === 100
                  ? 'bg-green-500'
                  : progressPercent > 50
                    ? 'bg-primary'
                    : 'bg-amber-500'
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Items */}
      {Object.entries(groupedItems).map(([group, groupItems]) => (
        <div key={group} className="space-y-1">
          {grouped && group !== 'default' && (
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              {group}
            </h4>
          )}
          <ul className="space-y-1">
            {groupItems.map((item) => {
              const config = statusConfig[item.status]

              return (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-center justify-between rounded-control border transition-colors',
                    compact ? 'px-2 py-1.5' : 'px-3 py-2',
                    item.status === 'complete'
                      ? 'border-green-400/20 bg-green-500/5 dark:border-green-500/15 dark:bg-green-500/10'
                      : item.status === 'incomplete'
                        ? 'border-red-400/20 bg-red-500/5 dark:border-red-500/15 dark:bg-red-500/10'
                        : 'border-border bg-surface'
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    {/* Status icon */}
                    <div
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                        config.bg
                      )}
                    >
                      <span className={config.iconColor}>{config.icon}</span>
                    </div>

                    {/* Label */}
                    <span
                      className={cn(
                        'font-medium',
                        compact ? 'text-xs' : 'text-sm',
                        item.status === 'complete'
                          ? 'text-green-700 dark:text-green-300'
                          : item.status === 'incomplete'
                            ? 'text-red-700 dark:text-red-300'
                            : 'text-ink'
                      )}
                    >
                      {item.label}
                    </span>
                  </div>

                  {/* Action button */}
                  {item.actionLabel && item.onAction && item.status !== 'complete' && (
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/**
 * Simple inline checklist for compact spaces
 */
export interface SimpleChecklistProps {
  items: Array<{ label: string; checked: boolean }>
  className?: string
}

export function SimpleChecklist({ items, className }: SimpleChecklistProps) {
  const checkedCount = items.filter((i) => i.checked).length

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {items.map((item, index) => (
        <span
          key={index}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium',
            item.checked
              ? 'border-green-400/30 bg-green-500/10 text-green-700 dark:text-green-300'
              : 'border-border bg-surface text-muted'
          )}
        >
          {item.checked ? (
            <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
          ) : (
            <span className="h-3 w-3 rounded-full border border-muted/40" />
          )}
          {item.label}
        </span>
      ))}
      <span className="text-xs text-muted">
        ({checkedCount}/{items.length})
      </span>
    </div>
  )
}
