import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import {
  formatDayHeading,
  formatRangeLabel,
  getRelativeDayLabel,
  parseIsoDate,
  type PlanningCalendarLanguage,
} from './planningCalendarDate'
import { planningStatus, statusPreviewClass } from './planningCalendarStatus'
import { buildGridStatusChips, comparePriorityEntries, statusCountsForDay } from './planningCalendarVm'
import { PlanningStatusCount } from './PlanningStatusCount'
import { ChevronLeft, ChevronRight, Calendar, Clock } from 'lucide-react'
import { cn } from '../../../lib/utils'

const GRID_PREVIEW_LIMIT = 1

export function PlanningGrid({
  range,
  selectedDate,
  entriesByDate,
  todayRefDate,
  language,
  t,
  onGoToToday,
  onShiftWeek,
  onSelectDate,
}: {
  range: { from: string; to: string; days: string[] }
  selectedDate: string
  entriesByDate: Map<string, OrdersV2PlanningCalendarItem[]>
  todayRefDate: Date
  language: PlanningCalendarLanguage
  t: (key: string) => string
  onGoToToday: () => void
  onShiftWeek: (direction: -1 | 1) => void
  onSelectDate: (isoDate: string) => void
}) {
  const todayIso = todayRefDate.toISOString().split('T')[0]

  return (
    <section data-testid="orders-v2-planning-calendar" className="rounded-xl border border-border bg-surface shadow-sm">
      {/* Navigation header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="orders-v2-planning-nav-prev-week"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink transition-colors hover:bg-surface-secondary"
            onClick={() => onShiftWeek(-1)}
            aria-label={t('ordersV2.planning.nav.prevWeek')}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            data-testid="orders-v2-planning-nav-today"
            className="flex h-9 items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            onClick={onGoToToday}
          >
            <Calendar className="h-4 w-4" />
            {t('ordersV2.planning.nav.today')}
          </button>
          <button
            type="button"
            data-testid="orders-v2-planning-nav-next-week"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink transition-colors hover:bg-surface-secondary"
            onClick={() => onShiftWeek(1)}
            aria-label={t('ordersV2.planning.nav.nextWeek')}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <div data-testid="orders-v2-planning-range-label" className="text-sm font-medium text-muted">
          {formatRangeLabel(range.from, range.to, language)}
        </div>
      </div>

      {/* Calendar grid */}
      <div className="grid gap-px bg-border md:grid-cols-7">
        {range.days.map((iso) => {
          const dayEntries = [...(entriesByDate.get(iso) ?? [])].sort(comparePriorityEntries)
          const preview = dayEntries.slice(0, GRID_PREVIEW_LIMIT)
          const hiddenCount = Math.max(dayEntries.length - GRID_PREVIEW_LIMIT, 0)
          const selected = iso === selectedDate
          const isToday = iso === todayIso
          const statusCounts = statusCountsForDay(dayEntries)
          const statusChips = buildGridStatusChips(statusCounts)

          return (
            <button
              key={iso}
              type="button"
              data-testid={`orders-v2-planning-grid-day-${iso}`}
              className={cn(
                'relative min-h-[140px] bg-surface p-3 text-left transition-all',
                'hover:bg-surface-secondary focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary',
                selected && 'bg-primary/5 ring-2 ring-inset ring-primary',
                isToday && !selected && 'bg-primary/[0.02]'
              )}
              onClick={() => onSelectDate(iso)}
            >
              {/* Day header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className={cn(
                    'text-sm font-semibold',
                    isToday ? 'text-primary' : 'text-ink'
                  )}>
                    {formatDayHeading(iso, language)}
                  </div>
                  <div
                    data-testid={`orders-v2-planning-grid-relative-${iso}`}
                    className={cn(
                      'mt-0.5 whitespace-nowrap text-xs',
                      isToday ? 'font-medium text-primary' : 'text-muted'
                    )}
                  >
                    {getRelativeDayLabel(parseIsoDate(iso), todayRefDate, t)}
                  </div>
                </div>

                {/* Count badge */}
                {dayEntries.length > 0 && (
                  <span
                    data-testid={`orders-v2-planning-grid-day-count-${iso}`}
                    className={cn(
                      'flex h-7 min-w-[28px] items-center justify-center rounded-full px-2 text-xs font-semibold',
                      selected
                        ? 'bg-primary text-white'
                        : 'bg-primary/10 text-primary'
                    )}
                  >
                    {dayEntries.length}
                  </span>
                )}
              </div>

              {/* Status chips */}
              {statusChips.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {statusChips.map((chip) => (
                    <PlanningStatusCount
                      key={`${iso}-${chip.key}`}
                      testId={`orders-v2-planning-grid-status-${iso}-${chip.key}`}
                      tone={chip.tone}
                      value={chip.value}
                      title={t(chip.labelKey)}
                    />
                  ))}
                </div>
              )}

              {/* Entries preview */}
              <div className="mt-3 space-y-1.5">
                {preview.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-dashed border-border py-3 px-2 text-center">
                    <Clock className="mx-auto h-4 w-4 text-muted" />
                    <span className="text-xs text-muted">{t('ordersV2.planning.emptyDay')}</span>
                  </div>
                ) : (
                  <>
                    {preview.map((entry) => (
                      <div
                        key={entry.orderId}
                        data-testid="orders-v2-planning-grid-preview-item"
                        className={cn(
                          'rounded-lg border px-2.5 py-2 transition-colors',
                          statusPreviewClass(planningStatus(entry))
                        )}
                      >
                        <div
                          data-testid={`orders-v2-planning-grid-preview-location-${entry.orderId}`}
                          className="truncate text-xs font-medium text-ink"
                        >
                          {entry.locationLabel}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-muted">
                          {entry.orderNumber}
                        </div>
                      </div>
                    ))}
                    {hiddenCount > 0 && (
                      <div
                        data-testid={`orders-v2-planning-grid-preview-more-${iso}`}
                        className="flex items-center justify-center rounded-lg bg-surface-secondary py-1.5 text-xs font-medium text-primary"
                      >
                        +{hiddenCount} wiecej
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Today indicator */}
              {isToday && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary" />
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
