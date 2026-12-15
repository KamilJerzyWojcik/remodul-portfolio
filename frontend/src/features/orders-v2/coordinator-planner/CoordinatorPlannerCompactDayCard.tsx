import { Badge } from '../../../shared/ui/Badge'
import { cn } from '../../../lib/utils'
import { formatDayNumber, formatWeekday } from './coordinatorPlannerDate'

interface CompactDayCardProps {
  iso: string
  language: string
  isToday: boolean
  loadCount: number
  unassignedCount: number
  isSelected?: boolean
  onClick?: () => void
}

/**
 * Compact day card for mobile/tablet views.
 * Shows only essential metrics: date, total orders, and unassigned indicator.
 */
export function CoordinatorPlannerCompactDayCard({
  iso,
  language,
  isToday,
  loadCount,
  unassignedCount,
  isSelected = false,
  onClick,
}: CompactDayCardProps) {
  const hasUnassigned = unassignedCount > 0

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center rounded-lg border px-2 py-2 transition touch-target-48',
        'min-w-[4rem] text-center',
        hasUnassigned && 'border-warning/50 bg-warning/10',
        isToday && !hasUnassigned && 'border-primary/50 bg-primary/5',
        !isToday && !hasUnassigned && 'border-border bg-surface-2 hover:bg-panel',
        isSelected && 'ring-2 ring-primary ring-offset-2'
      )}
      data-testid={`orders-v2-coordinator-planner-compact-day-${iso}`}
    >
      {/* Weekday */}
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted">
        {formatWeekday(iso, language)}
      </span>

      {/* Day number */}
      <span className={cn(
        'mt-0.5 text-sm font-semibold',
        isToday ? 'text-primary' : 'text-ink'
      )}>
        {formatDayNumber(iso, language)}
      </span>

      {/* Order count */}
      <span className="mt-1.5 text-lg font-bold text-ink">
        {loadCount}
      </span>

      {/* Indicators */}
      <div className="mt-1 flex items-center gap-1">
        {isToday && (
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        )}
        {hasUnassigned && (
          <Badge variant="warning" size="sm" className="text-[10px] px-1.5 py-0">
            {unassignedCount}
          </Badge>
        )}
      </div>
    </button>
  )
}

interface CompactDayCardRowProps {
  days: Array<{
    iso: string
    isToday: boolean
    loadCount: number
    unassignedCount: number
  }>
  language: string
  activeDayIso: string | null
  onSelectDay: (iso: string) => void
  t: (key: string) => string
  maxDays?: number
}

/**
 * Horizontal scrollable row of compact day cards.
 * Useful for mobile views where vertical space is limited.
 */
export function CoordinatorPlannerCompactDayCardRow({
  days,
  language,
  activeDayIso,
  onSelectDay,
  t,
  maxDays = 7,
}: CompactDayCardRowProps) {
  const visibleDays = days.slice(0, maxDays)

  return (
    <div
      className="flex gap-2 overflow-x-auto pb-2 hide-scrollbar"
      role="group"
      aria-label={t('ordersV2.coordinatorPlanner.daySelector')}
    >
      {visibleDays.map((day) => (
        <CoordinatorPlannerCompactDayCard
          key={day.iso}
          iso={day.iso}
          language={language}
          isToday={day.isToday}
          loadCount={day.loadCount}
          unassignedCount={day.unassignedCount}
          isSelected={activeDayIso === day.iso}
          onClick={() => onSelectDay(day.iso)}
        />
      ))}
    </div>
  )
}
