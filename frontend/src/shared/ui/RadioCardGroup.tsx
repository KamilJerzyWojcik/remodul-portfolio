import React from 'react'
import { cn } from '../../lib/utils'

export interface RadioCardOption<T extends string = string> {
  value: T
  label: string
  description?: string
  icon?: React.ReactNode
  disabled?: boolean
}

export interface RadioCardGroupProps<T extends string = string> {
  name: string
  value: T | null
  onChange: (value: T) => void
  options: RadioCardOption<T>[]
  /** Horizontal or vertical layout */
  direction?: 'horizontal' | 'vertical'
  /** Size variant */
  size?: 'sm' | 'md' | 'lg'
  className?: string
  testId?: string
}

const sizeStyles = {
  sm: {
    card: 'p-3 gap-2',
    label: 'text-sm font-medium',
    description: 'text-xs',
    icon: 'h-4 w-4',
  },
  md: {
    card: 'p-4 gap-3',
    label: 'text-base font-medium',
    description: 'text-sm',
    icon: 'h-5 w-5',
  },
  lg: {
    card: 'p-5 gap-4',
    label: 'text-lg font-semibold',
    description: 'text-sm',
    icon: 'h-6 w-6',
  },
}

export function RadioCardGroup<T extends string = string>({
  name,
  value,
  onChange,
  options,
  direction = 'horizontal',
  size = 'md',
  className,
  testId,
}: RadioCardGroupProps<T>) {
  const styles = sizeStyles[size]

  return (
    <div
      data-testid={testId}
      role="radiogroup"
      aria-label={name}
      className={cn(
        'flex',
        direction === 'horizontal' ? 'flex-row flex-wrap gap-3' : 'flex-col gap-2',
        className
      )}
    >
      {options.map((option) => {
        const isSelected = value === option.value
        const isDisabled = option.disabled

        return (
          <label
            key={option.value}
            className={cn(
              'group relative flex cursor-pointer rounded-control border transition-all',
              styles.card,
              direction === 'horizontal' ? 'flex-1 min-w-[140px]' : 'w-full',
              isSelected
                ? 'border-primary bg-primary/5 ring-1 ring-primary/30 dark:bg-primary/10'
                : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-2',
              isDisabled && 'cursor-not-allowed opacity-50'
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={isSelected}
              onChange={() => !isDisabled && onChange(option.value)}
              disabled={isDisabled}
              className="sr-only"
            />

            {/* Radio indicator */}
            <div
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 transition-colors',
                isSelected
                  ? 'border-primary bg-primary'
                  : 'border-muted/40 bg-transparent group-hover:border-primary/40'
              )}
            >
              {isSelected && (
                <div className="flex h-full w-full items-center justify-center">
                  <div className="h-1.5 w-1.5 rounded-full bg-white" />
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                {option.icon && (
                  <span className={cn('shrink-0 text-muted', styles.icon)}>
                    {option.icon}
                  </span>
                )}
                <span className={cn('text-ink', styles.label)}>{option.label}</span>
              </div>
              {option.description && (
                <p className={cn('mt-1 text-muted leading-relaxed', styles.description)}>
                  {option.description}
                </p>
              )}
            </div>
          </label>
        )
      })}
    </div>
  )
}

/**
 * Simplified toggle variant for binary choices
 */
export interface RadioToggleProps<T extends string = string> {
  name: string
  value: T | null
  onChange: (value: T) => void
  options: [RadioCardOption<T>, RadioCardOption<T>]
  className?: string
  testId?: string
}

export function RadioToggle<T extends string = string>({
  name,
  value,
  onChange,
  options,
  className,
  testId,
}: RadioToggleProps<T>) {
  return (
    <div
      data-testid={testId}
      role="radiogroup"
      aria-label={name}
      className={cn('inline-flex rounded-control border border-border bg-surface-2 p-1', className)}
    >
      {options.map((option) => {
        const isSelected = value === option.value
        const isDisabled = option.disabled

        return (
          <label
            key={option.value}
            className={cn(
              'relative flex cursor-pointer items-center gap-2 rounded-[calc(var(--radius-control)-4px)] px-4 py-2 text-sm font-medium transition-all',
              isSelected
                ? 'bg-surface text-ink shadow-sm'
                : 'text-muted hover:text-ink',
              isDisabled && 'cursor-not-allowed opacity-50'
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={isSelected}
              onChange={() => !isDisabled && onChange(option.value)}
              disabled={isDisabled}
              className="sr-only"
            />
            {option.icon && <span className="h-4 w-4">{option.icon}</span>}
            <span>{option.label}</span>
          </label>
        )
      })}
    </div>
  )
}
