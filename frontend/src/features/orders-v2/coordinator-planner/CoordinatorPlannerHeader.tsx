import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'
import { Button } from '../../../shared/ui/Button'
import { Badge } from '../../../shared/ui/Badge'

interface CoordinatorPlannerHeaderProps {
  t: (key: string) => string
  title: string
  subtitle: string
  rangeLabel: string
  rangeTestId?: string
  onNavigatePrevious: () => void
  onNavigateToday: () => void
  onNavigateNext: () => void
}

export function CoordinatorPlannerHeader({
  t,
  title,
  subtitle,
  rangeLabel,
  rangeTestId,
  onNavigatePrevious,
  onNavigateToday,
  onNavigateNext,
}: CoordinatorPlannerHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      {/* Title section */}
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-semibold text-ink sm:text-2xl xl:text-[1.75rem]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <Badge
          variant="outline"
          data-testid={rangeTestId}
          className="mt-2 text-xs font-semibold uppercase tracking-[0.12em]"
        >
          <Calendar className="mr-1.5 h-3 w-3" />
          {rangeLabel}
        </Badge>
      </div>

      {/* Controls section */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Navigation buttons */}
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={onNavigatePrevious}
            aria-label={t('ordersV2.coordinatorPlanner.nav.previous')}
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only sm:ml-1">
              {t('ordersV2.coordinatorPlanner.nav.previous')}
            </span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onNavigateToday}
            className="font-medium"
          >
            {t('ordersV2.planning.nav.today')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onNavigateNext}
            aria-label={t('ordersV2.coordinatorPlanner.nav.next')}
          >
            <span className="sr-only sm:not-sr-only sm:mr-1">
              {t('ordersV2.coordinatorPlanner.nav.next')}
            </span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
