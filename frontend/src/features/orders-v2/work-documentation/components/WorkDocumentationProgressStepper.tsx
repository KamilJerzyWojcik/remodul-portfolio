import { Camera, CheckCircle2, Circle, Clock, FileCheck, Thermometer } from 'lucide-react'

export type WorkDocumentationStepStatus = 'completed' | 'current' | 'pending' | 'error'

export interface WorkDocumentationStep {
  id: 'before' | 'during' | 'after' | 'cro'
  label: string
  status: WorkDocumentationStepStatus
  sublabel?: string
  onClick?: () => void
}

interface WorkDocumentationProgressStepperProps {
  steps: WorkDocumentationStep[]
  className?: string
}

const stepIcons = {
  before: Camera,
  during: Clock,
  after: FileCheck,
  cro: Thermometer,
}

const stepColors: Record<WorkDocumentationStepStatus, { bg: string; border: string; icon: string; text: string }> = {
  completed: {
    bg: 'bg-emerald-100 shadow-sm dark:bg-emerald-900',
    border: 'border-emerald-500 dark:border-emerald-600',
    icon: 'text-emerald-600 dark:text-emerald-300',
    text: 'text-emerald-800 dark:text-emerald-200',
  },
  current: {
    bg: 'bg-sky-100 shadow-md dark:bg-sky-900',
    border: 'border-sky-500 ring-2 ring-sky-400/40 dark:border-sky-500 dark:ring-sky-600',
    icon: 'text-sky-600 dark:text-sky-300',
    text: 'text-sky-800 dark:text-sky-200',
  },
  pending: {
    bg: 'bg-slate-100 dark:bg-slate-800',
    border: 'border-slate-300 dark:border-slate-600',
    icon: 'text-slate-400 dark:text-slate-500',
    text: 'text-slate-600 dark:text-slate-400',
  },
  error: {
    bg: 'bg-red-100 shadow-sm dark:bg-red-900',
    border: 'border-red-500 dark:border-red-600',
    icon: 'text-red-600 dark:text-red-300',
    text: 'text-red-800 dark:text-red-200',
  },
}

export function WorkDocumentationProgressStepper({ steps, className = '' }: WorkDocumentationProgressStepperProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {steps.map((step, index) => {
        const Icon = stepIcons[step.id]
        const colors = stepColors[step.status]
        const isLast = index === steps.length - 1

        return (
          <div key={step.id} className="flex items-center">
            <button
              type="button"
              onClick={step.onClick}
              disabled={!step.onClick}
              className={`
                flex flex-col items-center gap-1.5 rounded-lg border-2 px-3 py-2 transition-all
                ${colors.bg} ${colors.border}
                ${step.onClick ? 'cursor-pointer hover:shadow-md' : 'cursor-default'}
                min-w-[5.5rem]
              `}
            >
              <div className="flex items-center gap-1.5">
                {step.status === 'completed' ? (
                  <CheckCircle2 className={`h-5 w-5 ${colors.icon}`} />
                ) : step.status === 'current' ? (
                  <Icon className={`h-5 w-5 ${colors.icon}`} />
                ) : (
                  <Circle className={`h-5 w-5 ${colors.icon}`} />
                )}
                <span className={`text-xs font-bold uppercase tracking-wider ${colors.text}`}>
                  {step.label}
                </span>
              </div>
              {step.sublabel && (
                <span className={`text-[10px] ${colors.text} opacity-80`}>
                  {step.sublabel}
                </span>
              )}
            </button>
            
            {!isLast && (
              <div className={`
                mx-1 h-0.5 w-4 rounded-full
                ${index < steps.findIndex(s => s.status === 'current') || steps.every(s => s.status === 'completed')
                  ? 'bg-emerald-500 dark:bg-emerald-400'
                  : 'bg-slate-300 dark:bg-slate-600'
                }
              `} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// Compact variant for mobile
export function WorkDocumentationProgressStepperCompact({ steps, className = '' }: WorkDocumentationProgressStepperProps) {
  const currentIndex = steps.findIndex(s => s.status === 'current')
  const completedCount = steps.filter(s => s.status === 'completed').length
  const progress = (completedCount / steps.length) * 100

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Progress bar */}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden shadow-inner">
          <div 
            className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 dark:from-emerald-400 dark:to-sky-400 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {completedCount}/{steps.length}
        </span>
      </div>
      
      {/* Current step indicator */}
      {currentIndex >= 0 && (
        <div className="flex items-center gap-2">
          {(() => {
            const step = steps[currentIndex]
            const Icon = stepIcons[step.id]
            return (
              <>
                <Icon className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {step.label}
                </span>
                {step.sublabel && (
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    - {step.sublabel}
                  </span>
                )}
              </>
            )
          })()}
        </div>
      )}
    </div>
  )
}
