import { cn } from '../../lib/utils'
import { User, X, Star, Check } from 'lucide-react'

export type WorkerChipVariant = 'default' | 'selected' | 'foreman' | 'disabled' | 'suggested'
export type WorkerChipSize = 'sm' | 'md' | 'lg'

export interface WorkerChipProps {
  /** Worker name */
  name: string
  /** Optional avatar URL */
  avatarUrl?: string
  /** Variant style */
  variant?: WorkerChipVariant
  /** Size */
  size?: WorkerChipSize
  /** Show as selected (checkmark) */
  isSelected?: boolean
  /** Show foreman badge */
  isForeman?: boolean
  /** Show remove button */
  removable?: boolean
  /** Click handler */
  onClick?: () => void
  /** Remove handler */
  onRemove?: () => void
  /** Additional info (e.g. role, status) */
  subtitle?: string
  /** Additional class names */
  className?: string
  testId?: string
}

const variantStyles: Record<WorkerChipVariant, string> = {
  default: 'border-border bg-surface hover:border-primary/40 hover:bg-surface-2',
  selected: 'border-primary/40 bg-primary/10 text-primary dark:bg-primary/15',
  foreman: 'border-amber-400/40 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
  disabled: 'border-border bg-surface-2 text-muted cursor-not-allowed opacity-60',
  suggested: 'border-blue-400/30 bg-blue-500/5 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
}

const sizeStyles: Record<WorkerChipSize, { chip: string; avatar: string; name: string; subtitle: string }> = {
  sm: {
    chip: 'h-7 px-2 gap-1.5',
    avatar: 'h-5 w-5 text-[10px]',
    name: 'text-xs',
    subtitle: 'text-[10px]',
  },
  md: {
    chip: 'h-9 px-3 gap-2',
    avatar: 'h-6 w-6 text-xs',
    name: 'text-sm',
    subtitle: 'text-xs',
  },
  lg: {
    chip: 'h-11 px-4 gap-3',
    avatar: 'h-8 w-8 text-sm',
    name: 'text-base',
    subtitle: 'text-sm',
  },
}

export function WorkerChip({
  name,
  avatarUrl,
  variant = 'default',
  size = 'md',
  isSelected,
  isForeman,
  removable,
  onClick,
  onRemove,
  subtitle,
  className,
  testId,
}: WorkerChipProps) {
  const effectiveVariant = isForeman ? 'foreman' : isSelected ? 'selected' : variant
  const variantStyle = variantStyles[effectiveVariant]
  const sizeStyle = sizeStyles[size]

  // Get initials from name
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const chipContent = (
    <>
      {/* Avatar */}
      <div
        className={cn(
          'relative shrink-0 rounded-full bg-primary/20 text-primary flex items-center justify-center font-medium overflow-hidden',
          sizeStyle.avatar
        )}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          initials || <User className="h-3 w-3" />
        )}
        {isForeman && (
          <div className="absolute -bottom-0.5 -right-0.5 rounded-full bg-amber-500 p-0.5">
            <Star className="h-2 w-2 text-white fill-white" />
          </div>
        )}
      </div>

      {/* Name and subtitle */}
      <div className="flex flex-col items-start min-w-0">
        <span className={cn('font-medium truncate max-w-[120px]', sizeStyle.name)}>{name}</span>
        {subtitle && (
          <span className={cn('text-muted truncate max-w-[120px]', sizeStyle.subtitle)}>{subtitle}</span>
        )}
      </div>

      {/* Selection indicator */}
      {isSelected && !isForeman && (
        <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
      )}

      {/* Remove button */}
      {removable && onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="shrink-0 rounded-full p-0.5 hover:bg-ink/10 transition-colors"
          aria-label={`Remove ${name}`}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </>
  )

  const chipClasses = cn(
    'inline-flex items-center rounded-full border transition-all',
    sizeStyle.chip,
    variantStyle,
    onClick && effectiveVariant !== 'disabled' && 'cursor-pointer',
    className
  )

  if (onClick && effectiveVariant !== 'disabled') {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        className={chipClasses}
      >
        {chipContent}
      </button>
    )
  }

  return (
    <div data-testid={testId} className={chipClasses}>
      {chipContent}
    </div>
  )
}

/**
 * Worker chip group with add functionality
 */
export interface WorkerChipGroupProps {
  workers: Array<{ id: string; name: string; avatarUrl?: string; isForeman?: boolean }>
  onRemove?: (id: string) => void
  onAdd?: () => void
  addLabel?: string
  emptyLabel?: string
  maxVisible?: number
  size?: WorkerChipSize
  className?: string
}

export function WorkerChipGroup({
  workers,
  onRemove,
  onAdd,
  addLabel = 'Dodaj',
  emptyLabel = 'Brak wybranych',
  maxVisible = 5,
  size = 'md',
  className,
}: WorkerChipGroupProps) {
  const visibleWorkers = workers.slice(0, maxVisible)
  const hiddenCount = workers.length - maxVisible

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {visibleWorkers.length === 0 && !onAdd && (
        <span className="text-sm text-muted">{emptyLabel}</span>
      )}

      {visibleWorkers.map((worker) => (
        <WorkerChip
          key={worker.id}
          name={worker.name}
          avatarUrl={worker.avatarUrl}
          isForeman={worker.isForeman}
          size={size}
          removable={!!onRemove}
          onRemove={() => onRemove?.(worker.id)}
        />
      ))}

      {hiddenCount > 0 && (
        <span className="text-sm text-muted">+{hiddenCount} wiecej</span>
      )}

      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/5',
            size === 'sm' ? 'h-7' : size === 'lg' ? 'h-11' : 'h-9'
          )}
        >
          <span className="text-lg leading-none">+</span>
          {addLabel}
        </button>
      )}
    </div>
  )
}
