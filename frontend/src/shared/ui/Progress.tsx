import * as React from 'react'
import * as ProgressPrimitive from '@radix-ui/react-progress'
import { cn } from '../../lib/utils'

export type ProgressVariant = 'default' | 'success' | 'warning' | 'danger'

interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  variant?: ProgressVariant
  /** Show percentage label */
  showLabel?: boolean
  /** Custom label text */
  label?: string
  testId?: string
}

const variantStyles: Record<ProgressVariant, string> = {
  default: 'bg-primary',
  success: 'bg-success-accent',
  warning: 'bg-warning-accent',
  danger: 'bg-red-500',
}

const Progress = React.forwardRef<
  React.ComponentRef<typeof ProgressPrimitive.Root>,
  ProgressProps
>(
  (
    { className, value, variant = 'default', showLabel, label, testId, ...props },
    ref
  ) => (
    <div className="w-full">
      {(showLabel || label) && (
        <div className="mb-1.5 flex items-center justify-between text-sm">
          {label && <span className="font-medium text-ink">{label}</span>}
          {showLabel && (
            <span className="text-muted">{Math.round(value ?? 0)}%</span>
          )}
        </div>
      )}
      <ProgressPrimitive.Root
        ref={ref}
        data-testid={testId}
        className={cn(
          'relative h-2 w-full overflow-hidden rounded-full bg-surface-2',
          className
        )}
        {...props}
      >
        <ProgressPrimitive.Indicator
          className={cn(
            'h-full w-full flex-1 transition-all duration-300 ease-out',
            variantStyles[variant]
          )}
          style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
        />
      </ProgressPrimitive.Root>
    </div>
  )
)
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
