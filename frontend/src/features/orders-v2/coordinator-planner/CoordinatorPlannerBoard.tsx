import { useEffect, useRef, useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { Button } from '../../../shared/ui/Button'
import { Skeleton } from '../../../shared/ui/Skeleton'
import {
  formatDayNumber,
  formatWeekday,
} from './coordinatorPlannerDate'
import {
  CoordinatorPlannerBoardCard,
  CoordinatorPlannerBoardCardCompact,
} from './CoordinatorPlannerBoardCard'
import { CoordinatorPlannerDayCell } from './CoordinatorPlannerDayCell'
import { CoordinatorPlannerLaneCell } from './CoordinatorPlannerLaneCell'
import type { OrdersV2CoordinatorPlannerItem } from '../ordersV2Api'

const PLANNER_HEADER_HEIGHT_CLASS = 'h-[6.5rem]'
// Sticky column needs explicit bg for both modes - matches parent table background
const PLANNER_STICKY_COLUMN_CLASS = 'sticky left-0 z-10 bg-slate-50 dark:bg-surface-2 shadow-[10px_0_12px_-12px_rgba(15,23,42,0.15)]'
const REVEAL_TOP_TOLERANCE_PX = 24
const REVEAL_SCROLL_FALLBACK_MS = 250

// Responsive column widths based on daysToShow - increased for better readability
function getPlannerWidthClass(daysToShow: number): string {
  if (daysToShow <= 7) {
    // More space per day when showing fewer days
    return 'min-w-0 [--planner-day-width:9rem] [--planner-lane-width:10rem] sm:[--planner-day-width:10rem] sm:[--planner-lane-width:11rem] lg:[--planner-day-width:11rem]'
  }
  // 14 days view - balanced widths
  return 'min-w-0 [--planner-day-width:8rem] [--planner-lane-width:10rem] sm:[--planner-day-width:9rem] sm:[--planner-lane-width:11rem] xl:[--planner-day-width:9.5rem] xl:[--planner-lane-width:12rem]'
}

type CoordinatorPlannerBoardDay = {
  iso: string
  isToday: boolean
  loadCount: number
  assignedCount: number
  unassignedCount: number
}

type CoordinatorPlannerBoardRow = {
  laneId: string
  lanePrimaryLabel: string
  laneSecondaryLabel: string
  slotByDay: Record<string, OrdersV2CoordinatorPlannerItem[]>
  assignedDayCount: number
}

interface CoordinatorPlannerBoardProps {
  t: (key: string) => string
  language: string
  days: CoordinatorPlannerBoardDay[]
  unassignedByDay: Record<string, OrdersV2CoordinatorPlannerItem[]>
  foremanRows: CoordinatorPlannerBoardRow[]
  firstForemanLaneId: string | null
  selectedOrderId: string
  scrollRequest: { iso: string; token: number } | null
  onSelectOrder: (orderId: string) => void
  /** Number of days to display. Defaults to 14 (desktop). Use 7 for tablet. */
  daysToShow?: number
  /** Show compact cards without full details */
  compact?: boolean
  /** Loading state */
  loading?: boolean
  /** Class name for the wrapper */
  className?: string
}

export function CoordinatorPlannerBoard({
  t,
  language,
  days,
  unassignedByDay,
  foremanRows,
  firstForemanLaneId,
  selectedOrderId,
  scrollRequest,
  onSelectOrder,
  daysToShow = 14,
  compact = false,
  loading = false,
  className,
}: CoordinatorPlannerBoardProps) {
  const sectionRef = useRef<HTMLElement | null>(null)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const dayHeaderRefs = useRef<Record<string, HTMLDivElement | null>>({})

  function scrollBoard(direction: 'backward' | 'forward') {
    const node = scrollerRef.current
    if (!node) return

    const nextLeft = direction === 'backward'
      ? node.scrollLeft - Math.round(node.clientWidth * 0.72)
      : node.scrollLeft + Math.round(node.clientWidth * 0.72)

    node.scrollTo({ left: nextLeft, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!scrollRequest) return

    const section = sectionRef.current
    const node = scrollerRef.current
    const dayHeader = dayHeaderRefs.current[scrollRequest.iso]
    if (!section || !node || !dayHeader) return

    const scrollBoardToSelectedDay = () => {
      node.scrollTo({
        left: resolveHorizontalScrollLeft(node, dayHeader),
        behavior: 'smooth',
      })
    }

    if (!shouldRevealBoardSection(section)) {
      scrollBoardToSelectedDay()
      return
    }

    section.scrollIntoView({ behavior: 'smooth', block: 'start' })

    let rafId = 0
    let timeoutId = 0
    let finished = false

    const finishScroll = () => {
      if (finished) return
      finished = true
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      window.clearTimeout(timeoutId)
      scrollBoardToSelectedDay()
      dayHeader.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }

    const scrollBoardWhenSectionIsReady = () => {
      if (hasReachedViewportTop(section)) {
        finishScroll()
        return
      }

      rafId = window.requestAnimationFrame(scrollBoardWhenSectionIsReady)
    }

    rafId = window.requestAnimationFrame(scrollBoardWhenSectionIsReady)
    timeoutId = window.setTimeout(finishScroll, REVEAL_SCROLL_FALLBACK_MS)

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      window.clearTimeout(timeoutId)
    }
  }, [scrollRequest])

  // Slice days based on daysToShow prop
  const visibleDays = useMemo(() => days.slice(0, daysToShow), [days, daysToShow])
  const plannerWidthClass = getPlannerWidthClass(daysToShow)
  const PlannerCardComponent = compact ? CoordinatorPlannerBoardCardCompact : CoordinatorPlannerBoardCard

  if (loading) {
    return <CoordinatorPlannerBoardSkeleton daysToShow={daysToShow} />
  }

  return (
    <section
      ref={sectionRef}
      data-testid="orders-v2-coordinator-planner-board"
      className={cn(
        plannerWidthClass,
        'w-full space-y-3 rounded-surface border border-slate-200 bg-white p-3 sm:p-4 dark:border-border dark:bg-surface-2',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            data-testid="orders-v2-coordinator-planner-scroll-backward"
            onClick={() => scrollBoard('backward')}
            aria-label={t('ordersV2.coordinatorPlanner.nav.previous')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            data-testid="orders-v2-coordinator-planner-scroll-forward"
            onClick={() => scrollBoard('forward')}
            aria-label={t('ordersV2.coordinatorPlanner.nav.next')}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="hide-scrollbar w-full overflow-x-auto"
      >
        <table
          className="table-fixed border-separate border-spacing-0"
          style={{ width: `calc(var(--planner-lane-width) + ${visibleDays.length} * var(--planner-day-width))` }}
        >
          <colgroup>
            <col style={{ width: 'var(--planner-lane-width)' }} />
            {visibleDays.map((day) => (
              <col key={`col-${day.iso}`} style={{ width: 'var(--planner-day-width)' }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                className={`${PLANNER_STICKY_COLUMN_CLASS} ${PLANNER_HEADER_HEIGHT_CLASS} z-20 border-b border-r border-border px-4 text-left align-top`}
              >
                <div className="pt-3 text-sm font-semibold text-muted">
                  {t('ordersV2.coordinatorPlanner.lanes')}
                </div>
              </th>
              {visibleDays.map((day) => (
                <th
                  key={day.iso}
                  ref={(node) => {
                    dayHeaderRefs.current[day.iso] = node
                  }}
                  data-testid={`orders-v2-coordinator-planner-day-${day.iso}`}
                  className={`${PLANNER_HEADER_HEIGHT_CLASS} border-b border-border px-2 py-2 align-top text-center ${
                    day.isToday 
                      ? 'bg-blue-50 dark:bg-primary/15' 
                      : 'bg-slate-50 dark:bg-surface-2'
                  }`}
                >
                  <div className={`text-xs font-semibold uppercase tracking-[0.12em] ${
                    day.isToday ? 'text-blue-700 dark:text-primary' : 'text-slate-500 dark:text-muted'
                  }`}>{formatWeekday(day.iso, language)}</div>
                  <div className={`mt-1 text-lg font-bold ${
                    day.isToday ? 'text-blue-800 dark:text-primary' : 'text-slate-900 dark:text-ink'
                  }`}>{formatDayNumber(day.iso, language)}</div>
                  <div className="mt-2 flex flex-col items-center gap-1 text-xs">
                    <span
                      data-testid={`orders-v2-coordinator-planner-day-load-${day.iso}`}
                      className={`inline-flex min-w-7 justify-center rounded-full border px-2 py-0.5 font-bold ${
                        day.isToday
                          ? 'border-blue-400 bg-blue-100 text-blue-900 dark:border-primary/50 dark:bg-primary/20 dark:text-primary'
                          : 'border-slate-300 bg-slate-100 text-slate-800 dark:border-border dark:bg-surface dark:text-ink'
                      }`}
                    >
                      {day.loadCount}
                    </span>
                    <span className="text-slate-600 dark:text-muted">{t('ordersV2.coordinatorPlanner.load.assignedShort')} {day.assignedCount}</span>
                    {day.unassignedCount > 0 ? (
                      <span className="font-bold text-red-700 dark:text-red-400">
                        {t('ordersV2.coordinatorPlanner.load.unassignedShort')} {day.unassignedCount}
                      </span>
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <CoordinatorPlannerLaneCell
                testId="orders-v2-coordinator-planner-lane-lane-unassigned"
                title={t('ordersV2.coordinatorPlanner.unassignedTitle')}
                subtitle={t('ordersV2.coordinatorPlanner.unassignedSubtitle')}
                total={Object.values(unassignedByDay).flat().length}
                totalTestId="orders-v2-coordinator-planner-lane-total-lane-unassigned"
              />
              {visibleDays.map((day) => (
                <CoordinatorPlannerDayCell key={`unassigned-${day.iso}`} isToday={day.isToday}>
                  <div className="space-y-2">
                    {unassignedByDay[day.iso].map((item) => (
                      <PlannerCardComponent
                        key={item.orderId}
                        item={item}
                        selected={selectedOrderId === item.orderId}
                        t={t}
                        onSelectOrder={onSelectOrder}
                      />
                    ))}
                    {unassignedByDay[day.iso].length === 0 ? (
                      <div className="rounded-control border border-dashed border-border bg-surface-2/60 px-2 py-2 text-center text-xs text-muted">
                        {t('ordersV2.coordinatorPlanner.emptySlot')}
                      </div>
                    ) : null}
                  </div>
                </CoordinatorPlannerDayCell>
              ))}
            </tr>

            {foremanRows.map((row) => (
              <tr key={row.laneId}>
                <CoordinatorPlannerLaneCell
                  testId={row.laneId === firstForemanLaneId ? 'orders-v2-coordinator-planner-lane-lane-foreman' : undefined}
                  title={row.lanePrimaryLabel}
                  subtitle={row.laneSecondaryLabel}
                  total={row.assignedDayCount}
                  totalTestId={`orders-v2-coordinator-planner-lane-total-${row.laneId}`}
                />
                {visibleDays.map((day) => {
                  const slotItems = row.slotByDay[day.iso] ?? []

                  return (
                    <CoordinatorPlannerDayCell key={`${row.laneId}-${day.iso}`} isToday={day.isToday}>
                      {slotItems.length > 0 ? (
                        <div className="space-y-2">
                          {slotItems.map((slotItem) => (
                            <PlannerCardComponent
                              key={slotItem.orderId}
                              item={slotItem}
                              selected={selectedOrderId === slotItem.orderId}
                              t={t}
                              onSelectOrder={onSelectOrder}
                            />
                          ))}
                        </div>
                      ) : (
                        <div
                          data-testid={`orders-v2-coordinator-planner-empty-${row.laneId}-${day.iso}`}
                          className="rounded-control border border-dashed border-border bg-surface-2/60 px-2 py-2 text-center text-xs text-muted"
                        >
                          {t('ordersV2.coordinatorPlanner.emptySlot')}
                        </div>
                      )}
                    </CoordinatorPlannerDayCell>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function resolveHorizontalScrollLeft(node: HTMLDivElement, dayHeader: HTMLDivElement): number {
  const nodeRect = node.getBoundingClientRect()
  const dayRect = dayHeader.getBoundingClientRect()
  const dayCenterInContent = node.scrollLeft + (dayRect.left - nodeRect.left) + (dayRect.width / 2)
  const rawLeft = dayCenterInContent - (node.clientWidth / 2)
  const maxLeft = Math.max(0, node.scrollWidth - node.clientWidth)
  return Math.min(Math.max(rawLeft, 0), maxLeft)
}

function shouldRevealBoardSection(section: HTMLElement): boolean {
  const rect = section.getBoundingClientRect()
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight
  return rect.top < 0 || rect.bottom > viewportHeight
}

function hasReachedViewportTop(section: HTMLElement): boolean {
  const rect = section.getBoundingClientRect()
  return rect.top >= 0 && rect.top <= REVEAL_TOP_TOLERANCE_PX
}

/** Skeleton loader for the planner board */
function CoordinatorPlannerBoardSkeleton({ daysToShow }: { daysToShow: number }) {
  const plannerWidthClass = getPlannerWidthClass(daysToShow)
  
  return (
    <section
      className={cn(
        plannerWidthClass,
        'w-full space-y-3 rounded-surface border border-border bg-surface-2 p-3 sm:p-4'
      )}
    >
      <div className="flex justify-end">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-md" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
      </div>
      <div className="space-y-2">
        {/* Header row skeleton */}
        <div className="flex gap-2">
          <Skeleton className="h-24 w-[var(--planner-lane-width)]" />
          {Array.from({ length: Math.min(daysToShow, 7) }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-[var(--planner-day-width)]" />
          ))}
        </div>
        {/* Data rows skeleton */}
        {Array.from({ length: 3 }).map((_, rowIdx) => (
          <div key={rowIdx} className="flex gap-2">
            <Skeleton className="h-36 w-[var(--planner-lane-width)]" />
            {Array.from({ length: Math.min(daysToShow, 7) }).map((_, i) => (
              <Skeleton key={i} className="h-36 w-[var(--planner-day-width)]" />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
