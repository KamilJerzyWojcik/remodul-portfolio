import { cn } from '../../../lib/utils'

export function PlanningStatusCount({
  tone,
  value,
  testId,
  title,
}: {
  tone: 'amber' | 'yellow' | 'sky' | 'green' | 'emerald'
  value: number
  testId?: string
  title?: string
}) {
  return (
    <span
      data-testid={testId}
      title={title}
      className={cn(
        'rounded-control border px-1.5 py-0.5 text-xs font-medium',
        // Amber (missing details) - dark mode friendly
        tone === 'amber' &&
          'border-orange-400/50 bg-orange-500/15 text-orange-700 dark:border-orange-600/40 dark:bg-orange-900/30 dark:text-orange-300',
        // Yellow (missing estimate) - dark mode friendly
        tone === 'yellow' &&
          'border-amber-400/50 bg-amber-500/15 text-amber-700 dark:border-amber-600/40 dark:bg-amber-900/30 dark:text-amber-300',
        // Sky (ready) - dark mode friendly
        tone === 'sky' &&
          'border-sky-400/50 bg-sky-500/15 text-sky-700 dark:border-sky-600/40 dark:bg-sky-900/30 dark:text-sky-300',
        // Green (complete) - dark mode friendly
        tone === 'green' &&
          'border-slate-400/50 bg-slate-500/15 text-slate-700 dark:border-slate-500/40 dark:bg-slate-800/50 dark:text-slate-300',
        // Emerald (invoiced) - dark mode friendly
        tone === 'emerald' &&
          'border-emerald-500/50 bg-emerald-500/20 text-emerald-700 dark:border-emerald-600/40 dark:bg-emerald-900/30 dark:text-emerald-300'
      )}
    >
      {value}
    </span>
  )
}
