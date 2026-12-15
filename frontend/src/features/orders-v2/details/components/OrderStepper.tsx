import { Check, CircleDot, FileText, Users, Hammer, Receipt, ChevronRight } from 'lucide-react'
import { cn } from '../../../../lib/utils'
import type { OrdersV2FormStage } from '../../ordersV2Api'
import { buildOrdersV2Stepper } from '../../detailsPresentation'

export interface OrderStepperProps {
  currentStage: OrdersV2FormStage
  labels: Record<OrdersV2FormStage, string>
  /** Compact mode for mobile/sidebar */
  compact?: boolean
  /** Vertical layout */
  vertical?: boolean
  /** Test ID */
  testId?: string
  /** Class name */
  className?: string
}

type StepState = 'completed' | 'current' | 'upcoming'

// Icons for each stage
const stageIcons: Record<OrdersV2FormStage, typeof FileText> = {
  Inicjalizacja: FileText,
  ZbieranieInformacji: Users,
  WRealizacji: Hammer,
  WystawianieFaktury: Receipt,
}

interface StepIconProps {
  state: StepState
  stepNumber: number
  stage: OrdersV2FormStage
  compact?: boolean
  expanded?: boolean
}

function StepIcon({ state, stepNumber, stage, compact, expanded }: StepIconProps) {
  const size = expanded ? 'h-10 w-10' : compact ? 'h-5 w-5' : 'h-6 w-6'
  const iconSize = expanded ? 'h-5 w-5' : compact ? 'h-3 w-3' : 'h-4 w-4'
  const Icon = stageIcons[stage]

  if (state === 'completed') {
    return (
      <div
        className={cn(
          size,
          'flex items-center justify-center rounded-full bg-success-accent text-white',
          expanded && 'shadow-md'
        )}
      >
        <Check className={iconSize} strokeWidth={3} />
      </div>
    )
  }

  if (state === 'current') {
    return (
      <div
        className={cn(
          size,
          'flex items-center justify-center rounded-full border-2 border-primary bg-primary/10',
          expanded && 'shadow-md ring-4 ring-primary/20'
        )}
      >
        {expanded ? (
          <Icon className={cn(iconSize, 'text-primary')} />
        ) : (
          <CircleDot className={cn(iconSize, 'text-primary')} />
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        size,
        'flex items-center justify-center rounded-full border-2 border-border bg-surface text-muted'
      )}
    >
      {expanded ? (
        <Icon className={cn(iconSize, 'text-muted')} />
      ) : (
        <span className="text-xs font-medium">{stepNumber}</span>
      )}
    </div>
  )
}

interface StepConnectorProps {
  state: StepState
  vertical?: boolean
  compact?: boolean
  expanded?: boolean
}

function StepConnector({ state, vertical, compact, expanded }: StepConnectorProps) {
  const isCompleted = state === 'completed'

  if (vertical) {
    return (
      <div
        className={cn(
          'w-0.5 flex-1 min-h-4',
          expanded ? 'ml-5 my-1' : compact ? 'ml-2' : 'ml-3',
          isCompleted ? 'bg-success-accent' : 'bg-border'
        )}
      />
    )
  }

  return (
    <div
      className={cn(
        'h-0.5 flex-1',
        isCompleted ? 'bg-success-accent' : 'bg-border'
      )}
    />
  )
}

export function OrderStepper({
  currentStage,
  labels,
  compact = false,
  vertical = false,
  testId = 'order-stepper',
  className,
}: OrderStepperProps) {
  const steps = buildOrdersV2Stepper(currentStage)

  if (vertical) {
    return (
      <nav
        data-testid={testId}
        aria-label="Order progress"
        className={cn('flex flex-col', className)}
      >
        {steps.map((step, index) => (
          <div key={step.stage} className="flex">
            <div className="flex flex-col items-center">
              <StepIcon
                state={step.state}
                stepNumber={index + 1}
                stage={step.stage}
                compact={compact}
              />
              {index < steps.length - 1 && (
                <StepConnector
                  state={step.state}
                  vertical
                  compact={compact}
                />
              )}
            </div>
            <div className={cn('ml-3 pb-4', index === steps.length - 1 && 'pb-0')}>
              <p
                data-testid={`${testId}-step-${index + 1}`}
                data-state={step.state}
                className={cn(
                  'text-sm font-medium',
                  step.state === 'current' && 'text-primary',
                  step.state === 'completed' && 'text-ink',
                  step.state === 'upcoming' && 'text-muted'
                )}
              >
                {labels[step.stage]}
              </p>
            </div>
          </div>
        ))}
      </nav>
    )
  }

  return (
    <nav
      data-testid={testId}
      aria-label="Order progress"
      className={cn(
        'flex items-center',
        compact ? 'gap-1' : 'gap-2',
        className
      )}
    >
      {steps.map((step, index) => (
        <div
          key={step.stage}
          className={cn('flex items-center', index < steps.length - 1 && 'flex-1')}
        >
          <div className="flex items-center gap-2">
            <StepIcon
              state={step.state}
              stepNumber={index + 1}
              stage={step.stage}
              compact={compact}
            />
            {!compact && (
              <span
                data-testid={`${testId}-step-${index + 1}`}
                data-state={step.state}
                className={cn(
                  'text-sm font-medium whitespace-nowrap',
                  step.state === 'current' && 'text-primary',
                  step.state === 'completed' && 'text-ink',
                  step.state === 'upcoming' && 'text-muted'
                )}
              >
                {labels[step.stage]}
              </span>
            )}
          </div>
          {index < steps.length - 1 && (
            <div className={cn('flex-1', compact ? 'mx-1' : 'mx-3')}>
              <StepConnector state={step.state} compact={compact} />
            </div>
          )}
        </div>
      ))}
    </nav>
  )
}

/**
 * Compact horizontal stepper for mobile headers
 */
export function OrderStepperCompact({
  currentStage,
  labels,
  className,
}: {
  currentStage: OrdersV2FormStage
  labels: Record<OrdersV2FormStage, string>
  className?: string
}) {
  const steps = buildOrdersV2Stepper(currentStage)
  const currentIndex = steps.findIndex((s) => s.state === 'current')
  const currentLabel = labels[currentStage]

  return (
    <div
      data-testid="order-stepper-compact"
      className={cn('flex items-center gap-2', className)}
    >
      {/* Dots indicator */}
      <div className="flex items-center gap-1.5">
        {steps.map((step) => (
          <div
            key={step.stage}
            className={cn(
              'rounded-full transition-all',
              step.state === 'current' && 'h-2.5 w-2.5 bg-primary',
              step.state === 'completed' && 'h-2 w-2 bg-success-accent',
              step.state === 'upcoming' && 'h-2 w-2 bg-border'
            )}
          />
        ))}
      </div>
      
      {/* Current step label */}
      <span className="text-xs font-medium text-muted">
        {currentIndex + 1}/{steps.length}
      </span>
      <span className="text-xs text-ink truncate">Etap {currentIndex + 1}: {currentLabel}</span>
    </div>
  )
}

/**
 * OrderStepperExpanded - Large stepper with full phase details for coordinator
 * Shows icons, descriptions, and clear visual hierarchy
 */
export interface OrderStepperExpandedProps {
  currentStage: OrdersV2FormStage
  labels: Record<OrdersV2FormStage, string>
  descriptions?: Partial<Record<OrdersV2FormStage, string>>
  className?: string
  testId?: string
}

export function OrderStepperExpanded({
  currentStage,
  labels,
  descriptions = {},
  className,
  testId = 'order-stepper-expanded',
}: OrderStepperExpandedProps) {
  const steps = buildOrdersV2Stepper(currentStage)
  const currentIndex = steps.findIndex((s) => s.state === 'current')

  return (
    <div data-testid={testId} className={cn('', className)}>
      {/* Progress bar */}
      <div className="mb-4 flex items-center gap-2">
        <div className="h-2 flex-1 rounded-full bg-surface-2 overflow-hidden">
          <div 
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${((currentIndex) / (steps.length - 1)) * 100}%` }}
          />
        </div>
        <span className="text-sm font-semibold text-ink">
          {currentIndex + 1}/{steps.length}
        </span>
      </div>

      {/* Steps */}
      <div className="grid grid-cols-4 gap-2">
        {steps.map((step, index) => {
          const Icon = stageIcons[step.stage]
          const isCurrent = step.state === 'current'
          const isCompleted = step.state === 'completed'
          
          return (
            <div
              key={step.stage}
              data-testid={`${testId}-step-${index + 1}`}
              data-state={step.state}
              className={cn(
                'relative rounded-control border p-3 transition-all',
                isCurrent && 'border-primary bg-primary/5 ring-2 ring-primary/20',
                isCompleted && 'border-success-border bg-success-surface',
                !isCurrent && !isCompleted && 'border-border bg-surface-2 opacity-60'
              )}
            >
              {/* Step number badge */}
              <div className={cn(
                'absolute -top-2 -left-2 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                isCurrent && 'bg-primary text-white',
                isCompleted && 'bg-success-accent text-white',
                !isCurrent && !isCompleted && 'bg-border text-muted'
              )}>
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </div>

              {/* Icon */}
              <div className={cn(
                'mb-2 flex h-8 w-8 items-center justify-center rounded-lg',
                isCurrent && 'bg-primary/10 text-primary',
                isCompleted && 'bg-success-accent/10 text-success-accent',
                !isCurrent && !isCompleted && 'bg-surface text-muted'
              )}>
                <Icon className="h-4 w-4" />
              </div>

              {/* Label */}
              <p className={cn(
                'text-sm font-semibold',
                isCurrent && 'text-primary',
                isCompleted && 'text-success-ink',
                !isCurrent && !isCompleted && 'text-muted'
              )}>
                {labels[step.stage]}
              </p>

              {/* Description */}
              {descriptions[step.stage] && (
                <p className="mt-1 text-xs text-muted line-clamp-2">
                  {descriptions[step.stage]}
                </p>
              )}

              {/* Current indicator */}
              {isCurrent && (
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
                  <ChevronRight className="h-4 w-4 text-primary rotate-90" />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * OrderStepperBanner - Full-width banner with current phase highlight
 * Perfect for page headers
 */
export function OrderStepperBanner({
  currentStage,
  labels,
  description,
  className,
}: {
  currentStage: OrdersV2FormStage
  labels: Record<OrdersV2FormStage, string>
  description?: string
  className?: string
}) {
  const steps = buildOrdersV2Stepper(currentStage)
  const currentIndex = steps.findIndex((s) => s.state === 'current')
  const Icon = stageIcons[currentStage]

  return (
    <div 
      data-testid="order-stepper-banner"
      className={cn(
        'rounded-control border border-primary/30 bg-primary/5 p-4',
        className
      )}
    >
      <div className="flex items-start gap-4">
        {/* Large icon */}
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-6 w-6" />
        </div>

        <div className="flex-1 min-w-0">
          {/* Progress indicator */}
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Etap {currentIndex + 1} z {steps.length}
            </span>
            <div className="flex items-center gap-1">
              {steps.map((step) => (
                <div
                  key={step.stage}
                  className={cn(
                    'h-1.5 w-6 rounded-full',
                    step.state === 'completed' && 'bg-success-accent',
                    step.state === 'current' && 'bg-primary',
                    step.state === 'upcoming' && 'bg-border'
                  )}
                />
              ))}
            </div>
          </div>

          {/* Current stage name */}
          <h3 className="text-lg font-bold text-ink">{labels[currentStage]}</h3>

          {/* Description */}
          {description && (
            <p className="mt-1 text-sm text-muted">{description}</p>
          )}
        </div>
      </div>
    </div>
  )
}
