import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { Check, ChevronRight } from 'lucide-react'
import { Button } from './Button'

// ============================================================================
// Wizard Context
// ============================================================================

interface WizardContextValue {
  currentStep: number
  totalSteps: number
  goToStep: (step: number) => void
  nextStep: () => void
  prevStep: () => void
  isFirstStep: boolean
  isLastStep: boolean
  canGoBack: boolean
  canGoForward: boolean
}

const WizardContext = createContext<WizardContextValue | null>(null)

export function useWizard() {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('useWizard must be used within WizardProvider')
  return ctx
}

// ============================================================================
// Wizard Hook
// ============================================================================

interface UseWizardStepsOptions {
  totalSteps: number
  initialStep?: number
  onStepChange?: (step: number) => void
  validateStep?: (step: number) => boolean | Promise<boolean>
}

export function useWizardSteps({
  totalSteps,
  initialStep = 0,
  onStepChange,
  validateStep,
}: UseWizardStepsOptions) {
  const [currentStep, setCurrentStep] = useState(initialStep)
  const [isValidating, setIsValidating] = useState(false)

  const goToStep = useCallback(async (step: number) => {
    if (step < 0 || step >= totalSteps) return
    
    // Only validate when moving forward
    if (step > currentStep && validateStep) {
      setIsValidating(true)
      try {
        const isValid = await validateStep(currentStep)
        if (!isValid) {
          setIsValidating(false)
          return
        }
      } catch {
        setIsValidating(false)
        return
      }
      setIsValidating(false)
    }
    
    setCurrentStep(step)
    onStepChange?.(step)
  }, [currentStep, totalSteps, validateStep, onStepChange])

  const nextStep = useCallback(() => goToStep(currentStep + 1), [currentStep, goToStep])
  const prevStep = useCallback(() => goToStep(currentStep - 1), [currentStep, goToStep])

  return {
    currentStep,
    totalSteps,
    goToStep,
    nextStep,
    prevStep,
    isFirstStep: currentStep === 0,
    isLastStep: currentStep === totalSteps - 1,
    canGoBack: currentStep > 0,
    canGoForward: currentStep < totalSteps - 1,
    isValidating,
  }
}

// ============================================================================
// Wizard Provider
// ============================================================================

interface WizardProviderProps {
  children: ReactNode
  value: ReturnType<typeof useWizardSteps>
}

export function WizardProvider({ children, value }: WizardProviderProps) {
  return (
    <WizardContext.Provider value={value}>
      {children}
    </WizardContext.Provider>
  )
}

// ============================================================================
// Wizard Stepper (Visual indicator)
// ============================================================================

interface WizardStepperProps {
  steps: Array<{ label: string; description?: string }>
  currentStep: number
  onStepClick?: (step: number) => void
  className?: string
  variant?: 'default' | 'compact' | 'dots'
}

export function WizardStepper({
  steps,
  currentStep,
  onStepClick,
  className,
  variant = 'default',
}: WizardStepperProps) {
  if (variant === 'dots') {
    return (
      <div className={cn('flex items-center justify-center gap-2', className)}>
        {steps.map((_, index) => (
          <button
            key={index}
            type="button"
            onClick={() => onStepClick?.(index)}
            disabled={!onStepClick || index > currentStep}
            className={cn(
              'h-2.5 w-2.5 rounded-full transition-all',
              index === currentStep
                ? 'bg-primary w-6'
                : index < currentStep
                ? 'bg-primary/60 hover:bg-primary/80'
                : 'bg-border'
            )}
            aria-label={`Step ${index + 1}: ${steps[index].label}`}
          />
        ))}
      </div>
    )
  }

  if (variant === 'compact') {
    return (
      <div className={cn('flex items-center gap-2 text-sm', className)}>
        <span className="font-medium text-ink">
          Krok {currentStep + 1} z {steps.length}
        </span>
        <span className="text-muted">|</span>
        <span className="text-muted">{steps[currentStep]?.label}</span>
      </div>
    )
  }

  return (
    <nav className={cn('flex items-center', className)} aria-label="Progress">
      <ol className="flex w-full items-center">
        {steps.map((step, index) => {
          const isCompleted = index < currentStep
          const isCurrent = index === currentStep
          const isClickable = onStepClick && index <= currentStep

          return (
            <li
              key={index}
              className={cn(
                'flex items-center',
                index < steps.length - 1 && 'flex-1'
              )}
            >
              <button
                type="button"
                onClick={() => isClickable && onStepClick?.(index)}
                disabled={!isClickable}
                className={cn(
                  'group flex items-center gap-3',
                  isClickable && 'cursor-pointer'
                )}
              >
                {/* Step circle */}
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors',
                    isCompleted
                      ? 'border-primary bg-primary text-white'
                      : isCurrent
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-surface text-muted'
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    index + 1
                  )}
                </span>

                {/* Step label */}
                <span className="hidden sm:block">
                  <span
                    className={cn(
                      'block text-sm font-medium',
                      isCurrent ? 'text-ink' : 'text-muted'
                    )}
                  >
                    {step.label}
                  </span>
                  {step.description && (
                    <span className="block text-xs text-muted">
                      {step.description}
                    </span>
                  )}
                </span>
              </button>

              {/* Connector line */}
              {index < steps.length - 1 && (
                <div
                  className={cn(
                    'mx-4 h-0.5 flex-1',
                    isCompleted ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

// ============================================================================
// Wizard Step Content
// ============================================================================

interface WizardStepProps {
  children: ReactNode
  className?: string
}

export function WizardStep({ children, className }: WizardStepProps) {
  return (
    <div className={cn('animate-in fade-in-0 slide-in-from-right-4 duration-300', className)}>
      {children}
    </div>
  )
}

// ============================================================================
// Wizard Navigation
// ============================================================================

interface WizardNavigationProps {
  onBack?: () => void
  onNext?: () => void
  onSubmit?: () => void
  backLabel?: string
  nextLabel?: string
  submitLabel?: string
  isLoading?: boolean
  isLastStep?: boolean
  showBack?: boolean
  className?: string
}

export function WizardNavigation({
  onBack,
  onNext,
  onSubmit,
  backLabel = 'Wstecz',
  nextLabel = 'Dalej',
  submitLabel = 'Zapisz',
  isLoading = false,
  isLastStep = false,
  showBack = true,
  className,
}: WizardNavigationProps) {
  return (
    <div className={cn('flex items-center justify-between pt-6', className)}>
      <div>
        {showBack && onBack && (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            disabled={isLoading}
          >
            {backLabel}
          </Button>
        )}
      </div>
      <div>
        {isLastStep ? (
          <Button
            type="button"
            variant="primary"
            onClick={onSubmit}
            loading={isLoading}
          >
            {submitLabel}
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            onClick={onNext}
            loading={isLoading}
            rightIcon={<ChevronRight className="h-4 w-4" />}
          >
            {nextLabel}
          </Button>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// Wizard Container
// ============================================================================

interface WizardContainerProps {
  title?: string
  subtitle?: string
  steps: Array<{ label: string; description?: string }>
  currentStep: number
  onStepClick?: (step: number) => void
  children: ReactNode
  className?: string
  headerRight?: ReactNode
}

export function WizardContainer({
  title,
  subtitle,
  steps,
  currentStep,
  onStepClick,
  children,
  className,
  headerRight,
}: WizardContainerProps) {
  return (
    <div className={cn('mx-auto max-w-3xl', className)}>
      {/* Header */}
      {(title || headerRight) && (
        <div className="mb-6 flex items-start justify-between">
          <div>
            {title && (
              <h1 className="text-2xl font-semibold text-ink">{title}</h1>
            )}
            {subtitle && (
              <p className="mt-1 text-sm text-muted">{subtitle}</p>
            )}
          </div>
          {headerRight}
        </div>
      )}

      {/* Stepper */}
      <WizardStepper
        steps={steps}
        currentStep={currentStep}
        onStepClick={onStepClick}
        className="mb-8"
      />

      {/* Content */}
      <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
        {children}
      </div>
    </div>
  )
}
