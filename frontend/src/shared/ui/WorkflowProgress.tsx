import { Check, Circle, AlertCircle, Clock, ChevronRight, Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { ReactNode } from 'react'

export type WorkflowStepStatus = 'completed' | 'current' | 'pending' | 'blocked' | 'skipped'

export interface WorkflowStep {
  id: string
  label: string
  description?: string
  status: WorkflowStepStatus
  icon?: ReactNode
  action?: {
    label: string
    onClick: () => void
    variant?: 'primary' | 'secondary' | 'danger'
    disabled?: boolean
    loading?: boolean
  }
}

export interface WorkflowProgressProps {
  steps: WorkflowStep[]
  title?: string
  description?: string
  /** Show as vertical timeline */
  vertical?: boolean
  /** Compact mode without descriptions */
  compact?: boolean
  className?: string
  testId?: string
}

const statusConfig: Record<WorkflowStepStatus, {
  icon: typeof Check
  bgClass: string
  borderClass: string
  textClass: string
  lineClass: string
}> = {
  completed: {
    icon: Check,
    bgClass: 'bg-success-accent',
    borderClass: 'border-success-accent',
    textClass: 'text-white',
    lineClass: 'bg-success-accent',
  },
  current: {
    icon: Circle,
    bgClass: 'bg-primary/10',
    borderClass: 'border-primary',
    textClass: 'text-primary',
    lineClass: 'bg-border',
  },
  pending: {
    icon: Clock,
    bgClass: 'bg-surface',
    borderClass: 'border-border',
    textClass: 'text-muted',
    lineClass: 'bg-border',
  },
  blocked: {
    icon: AlertCircle,
    bgClass: 'bg-red-500/10',
    borderClass: 'border-red-500',
    textClass: 'text-red-600 dark:text-red-400',
    lineClass: 'bg-red-500/30',
  },
  skipped: {
    icon: Circle,
    bgClass: 'bg-surface-2',
    borderClass: 'border-border',
    textClass: 'text-muted/50',
    lineClass: 'bg-border/50',
  },
}

function StepIcon({ status, icon, size = 'default' }: { 
  status: WorkflowStepStatus
  icon?: ReactNode
  size?: 'default' | 'lg' 
}) {
  const config = statusConfig[status]
  const Icon = config.icon
  const sizeClass = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8'
  const iconSizeClass = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'

  return (
    <div className={cn(
      sizeClass,
      'flex items-center justify-center rounded-full border-2',
      config.bgClass,
      config.borderClass,
      config.textClass,
      status === 'current' && 'ring-4 ring-primary/20'
    )}>
      {icon || <Icon className={iconSizeClass} strokeWidth={status === 'completed' ? 3 : 2} />}
    </div>
  )
}

export function WorkflowProgress({
  steps,
  title,
  description,
  vertical = true,
  compact = false,
  className,
  testId = 'workflow-progress',
}: WorkflowProgressProps) {
  const completedCount = steps.filter(s => s.status === 'completed').length
  const progress = (completedCount / steps.length) * 100

  if (!vertical) {
    // Horizontal compact view
    return (
      <div data-testid={testId} className={cn('', className)}>
        {title && (
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-ink">{title}</h4>
            <span className="text-xs font-medium text-muted">
              {completedCount}/{steps.length} ukonczone
            </span>
          </div>
        )}
        
        {/* Progress bar */}
        <div className="mb-4 h-2 rounded-full bg-surface-2 overflow-hidden">
          <div 
            className="h-full bg-success-accent rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Horizontal steps */}
        <div className="flex items-center justify-between">
          {steps.map((step, index) => (
            <div key={step.id} className="flex items-center flex-1">
              <div className="flex flex-col items-center">
                <StepIcon status={step.status} icon={step.icon} />
                <span className={cn(
                  'mt-2 text-xs font-medium text-center max-w-[80px]',
                  step.status === 'current' && 'text-primary',
                  step.status === 'completed' && 'text-ink',
                  step.status === 'pending' && 'text-muted',
                  step.status === 'blocked' && 'text-red-600 dark:text-red-400'
                )}>
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className={cn(
                  'flex-1 h-0.5 mx-2',
                  steps[index].status === 'completed' ? 'bg-success-accent' : 'bg-border'
                )} />
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Vertical timeline view
  return (
    <div data-testid={testId} className={cn('', className)}>
      {(title || description) && (
        <div className="mb-4">
          {title && (
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-ink">{title}</h4>
              <span className="text-xs font-medium text-muted bg-surface-2 px-2 py-1 rounded-full">
                {completedCount}/{steps.length}
              </span>
            </div>
          )}
          {description && (
            <p className="mt-1 text-sm text-muted">{description}</p>
          )}
        </div>
      )}

      <div className="space-y-0">
        {steps.map((step, index) => {
          const config = statusConfig[step.status]
          const isLast = index === steps.length - 1

          return (
            <div 
              key={step.id} 
              data-testid={`${testId}-step-${step.id}`}
              className="relative flex gap-4"
            >
              {/* Timeline line */}
              {!isLast && (
                <div className={cn(
                  'absolute left-4 top-10 w-0.5 h-[calc(100%-2rem)]',
                  config.lineClass
                )} />
              )}

              {/* Icon */}
              <div className="shrink-0 z-10">
                <StepIcon status={step.status} icon={step.icon} size="lg" />
              </div>

              {/* Content */}
              <div className={cn(
                'flex-1 pb-6',
                isLast && 'pb-0'
              )}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h5 className={cn(
                      'text-sm font-semibold',
                      step.status === 'current' && 'text-primary',
                      step.status === 'completed' && 'text-success-ink dark:text-success-accent',
                      step.status === 'pending' && 'text-muted',
                      step.status === 'blocked' && 'text-red-600 dark:text-red-400'
                    )}>
                      {step.label}
                    </h5>
                    {!compact && step.description && (
                      <p className="mt-1 text-sm text-muted">{step.description}</p>
                    )}
                  </div>

                  {/* Action button */}
                  {step.action && (
                    <button
                      type="button"
                      onClick={step.action.onClick}
                      disabled={step.action.disabled || step.action.loading}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-all',
                        step.action.variant === 'primary' && 'bg-primary text-white hover:bg-primary/90',
                        step.action.variant === 'secondary' && 'bg-surface-2 text-ink hover:bg-panel border border-border',
                        step.action.variant === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
                        !step.action.variant && 'bg-surface-2 text-ink hover:bg-panel border border-border',
                        (step.action.disabled || step.action.loading) && 'opacity-50 cursor-not-allowed'
                      )}
                    >
                      {step.action.loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      {step.action.label}
                    </button>
                  )}
                </div>

                {/* Current step highlight */}
                {step.status === 'current' && (
                  <div className="mt-3 rounded-control border border-primary/30 bg-primary/5 p-3">
                    <div className="flex items-center gap-2 text-sm text-primary">
                      <Circle className="h-4 w-4 animate-pulse" />
                      <span className="font-medium">Aktualny krok</span>
                    </div>
                  </div>
                )}

                {/* Blocked warning */}
                {step.status === 'blocked' && (
                  <div className="mt-3 rounded-control border border-red-500/30 bg-red-500/5 p-3">
                    <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
                      <AlertCircle className="h-4 w-4" />
                      <span className="font-medium">Krok zablokowany</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * WorkflowProgressCompact - Minimal inline progress indicator
 */
export function WorkflowProgressCompact({
  steps,
  className,
}: {
  steps: Pick<WorkflowStep, 'id' | 'status'>[]
  className?: string
}) {
  const completedCount = steps.filter(s => s.status === 'completed').length

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="flex items-center gap-1">
        {steps.map((step) => (
          <div
            key={step.id}
            className={cn(
              'h-2 w-2 rounded-full',
              step.status === 'completed' && 'bg-success-accent',
              step.status === 'current' && 'bg-primary',
              step.status === 'pending' && 'bg-border',
              step.status === 'blocked' && 'bg-red-500',
              step.status === 'skipped' && 'bg-border/50'
            )}
          />
        ))}
      </div>
      <span className="text-xs font-medium text-muted">
        {completedCount}/{steps.length}
      </span>
    </div>
  )
}
