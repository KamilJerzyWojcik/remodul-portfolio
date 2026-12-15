import { Calendar, AlertCircle, Clock, PlayCircle, CheckCircle2 } from 'lucide-react'
import { cn } from '../../../lib/utils'

export type PlanningKpiStripCounts = {
  today: number
  missingDetails: number
  missingEstimate: number
  readyToStartExecution: number
  invoiced: number
}

interface KpiCardProps {
  testId: string
  label: string
  value: number
  icon: React.ReactNode
  variant: 'primary' | 'warning' | 'alert' | 'info' | 'success'
}

function KpiCard({ testId, label, value, icon, variant }: KpiCardProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'flex items-center gap-3 rounded-xl border p-4 transition-colors',
        variant === 'primary' && 'border-primary/20 bg-primary/5 hover:bg-primary/10',
        variant === 'warning' && 'border-warning/20 bg-warning/5 hover:bg-warning/10',
        variant === 'alert' && 'border-error/20 bg-error/5 hover:bg-error/10',
        variant === 'info' && 'border-primary/20 bg-primary/5 hover:bg-primary/10',
        variant === 'success' && 'border-success/20 bg-success/5 hover:bg-success/10'
      )}
    >
      <div
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
          variant === 'primary' && 'bg-primary/10 text-primary',
          variant === 'warning' && 'bg-warning/10 text-warning',
          variant === 'alert' && 'bg-error/10 text-error',
          variant === 'info' && 'bg-primary/10 text-primary',
          variant === 'success' && 'bg-success/10 text-success'
        )}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-medium text-muted">{label}</div>
        <div
          className={cn(
            'text-2xl font-bold',
            variant === 'primary' && 'text-primary',
            variant === 'warning' && 'text-warning',
            variant === 'alert' && 'text-error',
            variant === 'info' && 'text-primary',
            variant === 'success' && 'text-success'
          )}
        >
          {value}
        </div>
      </div>
    </div>
  )
}

export function PlanningKpiStrip({
  counts,
  t,
}: {
  counts: PlanningKpiStripCounts
  t: (key: string) => string
}) {
  return (
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <KpiCard
        testId="orders-v2-planning-kpi-today"
        label={t('ordersV2.planning.kpi.today')}
        value={counts.today}
        icon={<Calendar className="h-5 w-5" />}
        variant="primary"
      />
      <KpiCard
        testId="orders-v2-planning-kpi-missing-details"
        label={t('ordersV2.planning.kpi.missingDetails')}
        value={counts.missingDetails}
        icon={<AlertCircle className="h-5 w-5" />}
        variant="alert"
      />
      <KpiCard
        testId="orders-v2-planning-kpi-missing-estimate"
        label={t('ordersV2.planning.kpi.missingEstimate')}
        value={counts.missingEstimate}
        icon={<Clock className="h-5 w-5" />}
        variant="warning"
      />
      <KpiCard
        testId="orders-v2-planning-kpi-ready-to-start-execution"
        label={t('ordersV2.planning.kpi.readyToStartExecution')}
        value={counts.readyToStartExecution}
        icon={<PlayCircle className="h-5 w-5" />}
        variant="info"
      />
      <KpiCard
        testId="orders-v2-planning-kpi-invoiced"
        label={t('ordersV2.planning.kpi.invoiced')}
        value={counts.invoiced}
        icon={<CheckCircle2 className="h-5 w-5" />}
        variant="success"
      />
    </section>
  )
}
