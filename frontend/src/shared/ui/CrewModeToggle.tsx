import React from 'react'
import { cn } from '../../lib/utils'
import { Users, Building2, Check } from 'lucide-react'
import { Badge } from './Badge'

export type CrewMode = 'own' | 'delegation'

export interface CrewModeToggleProps {
  value: CrewMode | null
  onChange: (mode: CrewMode) => void
  /** Disable changes (read-only) */
  disabled?: boolean
  /** Show active badge on selected */
  showActiveBadge?: boolean
  /** Compact mode (smaller cards) */
  compact?: boolean
  /** Labels customization */
  labels?: {
    own?: string
    ownDescription?: string
    delegation?: string
    delegationDescription?: string
  }
  className?: string
  testId?: string
}

const defaultLabels = {
  own: 'Wlasna ekipa',
  ownDescription: 'Koordynator sam wybiera pracownikow i wskazuje brygadziste przed startem realizacji.',
  delegation: 'Delegacja do podwykonawcy',
  delegationDescription: 'Koordynator wybiera podwykonawce, a potem czeka na sklad ekipy i brygadziste po jego stronie.',
}

export function CrewModeToggle({
  value,
  onChange,
  disabled = false,
  showActiveBadge = true,
  compact = false,
  labels: customLabels,
  className,
  testId,
}: CrewModeToggleProps) {
  const labels = { ...defaultLabels, ...customLabels }

  const options: Array<{
    mode: CrewMode
    icon: React.ReactNode
    label: string
    description: string
  }> = [
    {
      mode: 'own',
      icon: <Users className={compact ? 'h-5 w-5' : 'h-6 w-6'} />,
      label: labels.own,
      description: labels.ownDescription,
    },
    {
      mode: 'delegation',
      icon: <Building2 className={compact ? 'h-5 w-5' : 'h-6 w-6'} />,
      label: labels.delegation,
      description: labels.delegationDescription,
    },
  ]

  return (
    <div
      data-testid={testId}
      role="radiogroup"
      aria-label="Wybor trybu ekipy"
      className={cn('grid gap-3', compact ? 'grid-cols-2' : 'md:grid-cols-2', className)}
    >
      {options.map((option) => {
        const isSelected = value === option.mode

        return (
          <label
            key={option.mode}
            data-testid={testId ? `${testId}-${option.mode}-select` : undefined}
            className={cn(
              'group relative flex cursor-pointer rounded-control border transition-all',
              compact ? 'p-3 gap-3' : 'p-4 gap-4',
              isSelected
                ? 'border-primary bg-primary/5 ring-1 ring-primary/20 dark:bg-primary/10'
                : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-2',
              disabled && 'cursor-not-allowed opacity-60'
            )}
          >
            <input
              type="radio"
              name="crew-mode"
              value={option.mode}
              checked={isSelected}
              onChange={() => !disabled && onChange(option.mode)}
              disabled={disabled}
              className="sr-only"
            />

            {/* Icon container */}
            <div
              className={cn(
                'flex shrink-0 items-center justify-center rounded-lg transition-colors',
                compact ? 'h-10 w-10' : 'h-12 w-12',
                isSelected
                  ? 'bg-primary/10 text-primary'
                  : 'bg-surface-2 text-muted group-hover:text-ink'
              )}
            >
              {option.icon}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'font-semibold text-ink',
                    compact ? 'text-sm' : 'text-base'
                  )}
                >
                  {option.label}
                </span>
                {isSelected && showActiveBadge && (
                  <Badge variant="brand" size="sm">
                    <Check className="mr-1 h-3 w-3" />
                    Aktywny
                  </Badge>
                )}
              </div>
              {!compact && (
                <p className="mt-1 text-sm text-muted leading-relaxed">
                  {option.description}
                </p>
              )}
            </div>

            {/* Selection indicator */}
            <div
              className={cn(
                'absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors',
                isSelected
                  ? 'border-primary bg-primary'
                  : 'border-muted/30 bg-transparent'
              )}
            >
              {isSelected && <Check className="h-3 w-3 text-white" />}
            </div>
          </label>
        )
      })}
    </div>
  )
}

/**
 * Compact inline version for headers
 */
export interface CrewModeIndicatorProps {
  mode: CrewMode | null
  className?: string
}

export function CrewModeIndicator({ mode, className }: CrewModeIndicatorProps) {
  if (!mode) return null

  const isOwn = mode === 'own'

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5',
        isOwn
          ? 'border-primary/30 bg-primary/10 text-primary'
          : 'border-violet-400/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
        className
      )}
    >
      {isOwn ? <Users className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
      <span className="text-sm font-medium">
        {isOwn ? 'Wlasna ekipa' : 'Delegacja'}
      </span>
    </div>
  )
}
