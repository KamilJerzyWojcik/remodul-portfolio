import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  User,
  Edit,
  Upload,
  Send,
  XCircle,
} from 'lucide-react'

// =============================================================================
// TYPES
// =============================================================================

export type TimelineItemStatus = 'success' | 'pending' | 'warning' | 'error' | 'info' | 'neutral'

export interface TimelineItem {
  id: string
  title: string
  description?: string
  timestamp: string
  actor?: string
  actorRole?: string
  status?: TimelineItemStatus
  icon?: ReactNode
  metadata?: Record<string, string | number>
}

export interface TimelineProps {
  items: TimelineItem[]
  /** Show connector line between items */
  showConnector?: boolean
  /** Compact mode with smaller spacing */
  compact?: boolean
  /** Maximum items to show before "show more" */
  maxItems?: number
  /** Whether expanded (showing all items) */
  isExpanded?: boolean
  /** Toggle expand callback */
  onToggle?: () => void
  /** Show more label */
  showMoreLabel?: string
  /** Show less label */
  showLessLabel?: string
  /** Empty state label */
  emptyLabel?: string
  /** Title for the timeline section */
  title?: string
  /** Additional className */
  className?: string
  /** Test ID */
  testId?: string
}

// =============================================================================
// STATUS CONFIG
// =============================================================================

const statusConfig: Record<
  TimelineItemStatus,
  { bg: string; border: string; icon: string; dot: string }
> = {
  success: {
    bg: 'bg-green-50 dark:bg-green-900/20',
    border: 'border-green-200 dark:border-green-800',
    icon: 'text-green-600 dark:text-green-400',
    dot: 'bg-green-500',
  },
  pending: {
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-200 dark:border-amber-800',
    icon: 'text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  warning: {
    bg: 'bg-orange-50 dark:bg-orange-900/20',
    border: 'border-orange-200 dark:border-orange-800',
    icon: 'text-orange-600 dark:text-orange-400',
    dot: 'bg-orange-500',
  },
  error: {
    bg: 'bg-red-50 dark:bg-red-900/20',
    border: 'border-red-200 dark:border-red-800',
    icon: 'text-red-600 dark:text-red-400',
    dot: 'bg-red-500',
  },
  info: {
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    border: 'border-blue-200 dark:border-blue-800',
    icon: 'text-blue-600 dark:text-blue-400',
    dot: 'bg-blue-500',
  },
  neutral: {
    bg: 'bg-surface',
    border: 'border-border',
    icon: 'text-muted',
    dot: 'bg-muted',
  },
}

// =============================================================================
// DEFAULT ICONS
// =============================================================================

const defaultIcons: Record<string, ReactNode> = {
  created: <FileText className="h-4 w-4" />,
  updated: <Edit className="h-4 w-4" />,
  submitted: <Send className="h-4 w-4" />,
  uploaded: <Upload className="h-4 w-4" />,
  completed: <CheckCircle2 className="h-4 w-4" />,
  pending: <Clock className="h-4 w-4" />,
  rejected: <XCircle className="h-4 w-4" />,
  warning: <AlertCircle className="h-4 w-4" />,
  user: <User className="h-4 w-4" />,
}

export function getDefaultIcon(eventType: string): ReactNode {
  const normalizedType = eventType.toLowerCase()
  for (const [key, icon] of Object.entries(defaultIcons)) {
    if (normalizedType.includes(key)) {
      return icon
    }
  }
  return defaultIcons.user
}

// =============================================================================
// TIMELINE ITEM COMPONENT
// =============================================================================

function TimelineItemCard({
  item,
  showConnector,
  isLast,
  compact,
}: {
  item: TimelineItem
  showConnector: boolean
  isLast: boolean
  compact: boolean
}) {
  const status = item.status ?? 'neutral'
  const config = statusConfig[status]

  return (
    <div className="relative flex gap-3">
      {/* Timeline connector */}
      {showConnector && (
        <div className="flex flex-col items-center">
          {/* Dot */}
          <div
            className={cn(
              'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
              config.bg,
              'border',
              config.border
            )}
          >
            <span className={config.icon}>
              {item.icon ?? getDefaultIcon(item.title)}
            </span>
          </div>
          {/* Line */}
          {!isLast && (
            <div className="w-0.5 flex-1 bg-border" />
          )}
        </div>
      )}

      {/* Content */}
      <div
        className={cn(
          'flex-1 rounded-lg border px-4 py-3',
          config.bg,
          config.border,
          compact ? 'py-2 px-3' : 'py-3 px-4',
          !showConnector && 'mb-2'
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className={cn('font-medium text-ink', compact ? 'text-sm' : 'text-sm')}>
              {item.title}
            </p>
            {item.description && (
              <p className={cn('text-muted mt-0.5', compact ? 'text-xs' : 'text-sm')}>
                {item.description}
              </p>
            )}
          </div>
          <time className={cn('text-muted shrink-0', compact ? 'text-xs' : 'text-xs')}>
            {item.timestamp}
          </time>
        </div>

        {/* Actor info */}
        {(item.actor || item.actorRole) && (
          <div className={cn('flex items-center gap-1.5 mt-2', compact ? 'text-xs' : 'text-xs')}>
            <User className="h-3 w-3 text-muted" />
            <span className="text-muted">
              {item.actor}
              {item.actorRole && <span className="opacity-70"> ({item.actorRole})</span>}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

// =============================================================================
// MAIN TIMELINE COMPONENT
// =============================================================================

export function Timeline({
  items,
  showConnector = true,
  compact = false,
  maxItems = 3,
  isExpanded = false,
  onToggle,
  showMoreLabel = 'Pokaz wiecej',
  showLessLabel = 'Pokaz mniej',
  emptyLabel = 'Brak historii',
  title,
  className,
  testId = 'timeline',
}: TimelineProps) {
  const displayedItems = isExpanded ? items : items.slice(0, maxItems)
  const hasMore = items.length > maxItems

  return (
    <section
      data-testid={testId}
      className={cn('rounded-surface border border-border bg-surface2 p-4', className)}
    >
      {title && (
        <h2 className="text-base font-semibold text-ink mb-4">{title}</h2>
      )}

      {items.length === 0 ? (
        <div
          data-testid={`${testId}-empty`}
          className="rounded-control border border-border bg-surface px-4 py-3 text-sm text-muted text-center"
        >
          {emptyLabel}
        </div>
      ) : (
        <div className={cn('space-y-0', !showConnector && 'space-y-2')}>
          {displayedItems.map((item, index) => (
            <TimelineItemCard
              key={item.id}
              item={item}
              showConnector={showConnector}
              isLast={index === displayedItems.length - 1}
              compact={compact}
            />
          ))}
        </div>
      )}

      {hasMore && onToggle && (
        <button
          type="button"
          data-testid={`${testId}-toggle`}
          onClick={onToggle}
          className={cn(
            'mt-3 w-full rounded-control border border-border bg-surface px-3 py-2',
            'text-sm text-primary hover:bg-surface2 transition-colors',
            'flex items-center justify-center gap-2'
          )}
        >
          {isExpanded ? showLessLabel : `${showMoreLabel} (${items.length - maxItems})`}
        </button>
      )}
    </section>
  )
}

// =============================================================================
// SIMPLE TIMELINE (without cards, just dots and text)
// =============================================================================

export function SimpleTimeline({
  items,
  className,
  testId = 'simple-timeline',
}: {
  items: Array<{ id: string; text: string; timestamp: string; status?: TimelineItemStatus }>
  className?: string
  testId?: string
}) {
  return (
    <div data-testid={testId} className={cn('space-y-3', className)}>
      {items.map((item, index) => {
        const status = item.status ?? 'neutral'
        const config = statusConfig[status]
        const isLast = index === items.length - 1

        return (
          <div key={item.id} className="relative flex gap-3">
            {/* Dot and line */}
            <div className="flex flex-col items-center">
              <div className={cn('h-2.5 w-2.5 rounded-full shrink-0 mt-1.5', config.dot)} />
              {!isLast && <div className="w-0.5 flex-1 bg-border mt-1" />}
            </div>

            {/* Content */}
            <div className="flex-1 pb-3">
              <p className="text-sm text-ink">{item.text}</p>
              <time className="text-xs text-muted">{item.timestamp}</time>
            </div>
          </div>
        )
      })}
    </div>
  )
}
