import { MapPin, AlertTriangle, Clock, CheckCircle, Receipt, FileText } from 'lucide-react'
import { cn } from '../../../lib/utils'
import {
  badgeClass,
  plannerCardClass,
} from './coordinatorPlannerStyles'
import type {
  OrdersV2CoordinatorPlannerBadge,
  OrdersV2CoordinatorPlannerItem,
} from '../ordersV2Api'

const BADGE_LABEL_KEYS: Record<OrdersV2CoordinatorPlannerBadge, string> = {
  MissingDetails: 'ordersV2.planning.status.missingDetails',
  MissingEstimate: 'ordersV2.planning.status.missingEstimate',
  ReadyToStartExecution: 'ordersV2.planning.status.readyToStartExecution',
  WorkDocumentations: 'ordersV2.planning.status.awaitingWorkDocumentationSeal',
  Invoices: 'ordersV2.coordinatorPlanner.badge.invoices',
  Completed: 'ordersV2.coordinatorPlanner.badge.completed',
  Complete: 'ordersV2.planning.status.complete',
}

const BADGE_ICONS: Record<OrdersV2CoordinatorPlannerBadge, typeof AlertTriangle> = {
  MissingDetails: FileText,
  MissingEstimate: Clock,
  ReadyToStartExecution: CheckCircle,
  WorkDocumentations: FileText,
  Invoices: Receipt,
  Completed: CheckCircle,
  Complete: CheckCircle,
}

export function CoordinatorPlannerBoardCard({
  item,
  selected,
  t,
  onSelectOrder,
}: {
  item: OrdersV2CoordinatorPlannerItem
  selected: boolean
  t: (key: string) => string
  onSelectOrder: (orderId: string) => void
}) {
  const cardToneClass = plannerCardClass(item.plannerBadge)
  const BadgeIcon = BADGE_ICONS[item.plannerBadge]
  const isWarning = item.plannerBadge === 'MissingDetails' || item.plannerBadge === 'MissingEstimate'

  return (
    <button
      type="button"
      data-testid={`orders-v2-coordinator-planner-card-${item.orderId}`}
      onClick={() => onSelectOrder(item.orderId)}
      className={cn(
        'group block w-full rounded-control border text-left transition-all touch-target-48',
        'min-h-[5.5rem] p-3',
        selected
          ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
          : `${cardToneClass} hover:scale-[1.02] hover:shadow-md`,
        isWarning && !selected && 'animate-pulse-subtle'
      )}
    >
      {/* Status Badge - larger and clearer */}
      <div className="mb-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
            badgeClass(item.plannerBadge)
          )}
        >
          <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t(BADGE_LABEL_KEYS[item.plannerBadge])}</span>
        </span>
      </div>

      {/* Location - larger text with explicit colors for contrast */}
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
        <span className="text-sm font-semibold leading-snug line-clamp-2">
          {item.locationLabel}
        </span>
      </div>

      {/* Hint/Time window */}
      {(item.timeWindowLabel || item.plannerHint) && (
        <div className="mt-2 text-xs opacity-75 line-clamp-1">
          {item.timeWindowLabel || t(item.plannerHint)}
        </div>
      )}

      {/* Hover indicator */}
      <div className={cn(
        'absolute inset-x-0 bottom-0 h-1 rounded-b-control transition-all',
        'bg-transparent group-hover:bg-primary/40',
        selected && 'bg-primary'
      )} />
    </button>
  )
}

/**
 * Compact variant for smaller displays
 */
export function CoordinatorPlannerBoardCardCompact({
  item,
  selected,
  t,
  onSelectOrder,
}: {
  item: OrdersV2CoordinatorPlannerItem
  selected: boolean
  t: (key: string) => string
  onSelectOrder: (orderId: string) => void
}) {
  const cardToneClass = plannerCardClass(item.plannerBadge)
  const BadgeIcon = BADGE_ICONS[item.plannerBadge]

  return (
    <button
      type="button"
      data-testid={`orders-v2-coordinator-planner-card-compact-${item.orderId}`}
      onClick={() => onSelectOrder(item.orderId)}
      className={cn(
        'block w-full rounded-control border text-left transition-all',
        'p-2',
        selected
          ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
          : `${cardToneClass} hover:bg-panel`
      )}
    >
      {/* Badge icon only */}
      <div className="flex items-center gap-2 mb-1">
        <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="text-xs font-medium text-ink truncate">{item.locationLabel}</span>
      </div>
      <div className="text-[10px] text-muted truncate">
        {t(BADGE_LABEL_KEYS[item.plannerBadge])}
      </div>
    </button>
  )
}
