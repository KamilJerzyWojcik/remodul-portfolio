import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { Button } from './Button'
import {
  FileText,
  Calendar,
  Users,
  Search,
  Inbox,
  FolderOpen,
  AlertCircle,
} from 'lucide-react'

// =============================================================================
// TYPES
// =============================================================================

export type EmptyStateVariant =
  | 'default'
  | 'no-results'
  | 'no-data'
  | 'no-orders'
  | 'no-calendar'
  | 'no-partners'
  | 'error'

export interface EmptyStateProps {
  /** Predefined variant with icon and default text */
  variant?: EmptyStateVariant
  /** Custom title (overrides variant default) */
  title?: string
  /** Custom description (overrides variant default) */
  description?: string
  /** Custom icon (overrides variant default) */
  icon?: ReactNode
  /** Primary action button */
  action?: {
    label: string
    onClick: () => void
    variant?: 'primary' | 'secondary' | 'outline'
  }
  /** Secondary action button */
  secondaryAction?: {
    label: string
    onClick: () => void
  }
  /** Size variant */
  size?: 'sm' | 'md' | 'lg'
  /** Additional className */
  className?: string
  /** Test ID for testing */
  testId?: string
}

// =============================================================================
// VARIANT CONFIGS
// =============================================================================

const variantConfig: Record<
  EmptyStateVariant,
  {
    icon: ReactNode
    title: string
    description: string
    iconBg: string
    iconColor: string
  }
> = {
  default: {
    icon: <Inbox className="h-8 w-8" />,
    title: 'Brak danych',
    description: 'Nie ma jeszcze zadnych elementow do wyswietlenia.',
    iconBg: 'bg-muted/20',
    iconColor: 'text-muted',
  },
  'no-results': {
    icon: <Search className="h-8 w-8" />,
    title: 'Brak wynikow',
    description: 'Nie znaleziono elementow pasujacych do kryteriow wyszukiwania.',
    iconBg: 'bg-blue-50 dark:bg-blue-900/20',
    iconColor: 'text-blue-500',
  },
  'no-data': {
    icon: <FolderOpen className="h-8 w-8" />,
    title: 'Brak danych',
    description: 'Rozpocznij od dodania pierwszego elementu.',
    iconBg: 'bg-muted/20',
    iconColor: 'text-muted',
  },
  'no-orders': {
    icon: <FileText className="h-8 w-8" />,
    title: 'Brak zlecen',
    description: 'Nie masz jeszcze zadnych zlecen. Utworz nowe zlecenie, aby rozpoczac.',
    iconBg: 'bg-primary/10',
    iconColor: 'text-primary',
  },
  'no-calendar': {
    icon: <Calendar className="h-8 w-8" />,
    title: 'Brak zlecen na ten dzien',
    description: 'Nie ma zaplanowanych zlecen na wybrany dzien.',
    iconBg: 'bg-amber-50 dark:bg-amber-900/20',
    iconColor: 'text-amber-500',
  },
  'no-partners': {
    icon: <Users className="h-8 w-8" />,
    title: 'Brak partnerow',
    description: 'Dodaj pierwszego partnera, aby moc przypisywac go do zlecen.',
    iconBg: 'bg-green-50 dark:bg-green-900/20',
    iconColor: 'text-green-500',
  },
  error: {
    icon: <AlertCircle className="h-8 w-8" />,
    title: 'Wystapil blad',
    description: 'Nie udalo sie zaladowac danych. Sprobuj ponownie.',
    iconBg: 'bg-red-50 dark:bg-red-900/20',
    iconColor: 'text-red-500',
  },
}

const sizeConfig = {
  sm: {
    container: 'py-8 px-4',
    iconWrapper: 'h-12 w-12',
    iconSize: 'h-6 w-6',
    title: 'text-sm font-medium',
    description: 'text-xs',
    gap: 'gap-3',
  },
  md: {
    container: 'py-12 px-6',
    iconWrapper: 'h-16 w-16',
    iconSize: 'h-8 w-8',
    title: 'text-base font-semibold',
    description: 'text-sm',
    gap: 'gap-4',
  },
  lg: {
    container: 'py-16 px-8',
    iconWrapper: 'h-20 w-20',
    iconSize: 'h-10 w-10',
    title: 'text-lg font-semibold',
    description: 'text-base',
    gap: 'gap-5',
  },
}

// =============================================================================
// COMPONENT
// =============================================================================

export function EmptyState({
  variant = 'default',
  title,
  description,
  icon,
  action,
  secondaryAction,
  size = 'md',
  className,
  testId = 'empty-state',
}: EmptyStateProps) {
  const config = variantConfig[variant]
  const sizeStyles = sizeConfig[size]

  const displayTitle = title ?? config.title
  const displayDescription = description ?? config.description
  const displayIcon = icon ?? config.icon

  return (
    <div
      data-testid={testId}
      className={cn(
        'flex flex-col items-center justify-center text-center',
        sizeStyles.container,
        sizeStyles.gap,
        className
      )}
    >
      {/* Icon */}
      <div
        className={cn(
          'flex items-center justify-center rounded-full',
          sizeStyles.iconWrapper,
          config.iconBg,
          config.iconColor
        )}
      >
        {displayIcon}
      </div>

      {/* Text content */}
      <div className="flex flex-col gap-1 max-w-sm">
        <h3 className={cn('text-ink', sizeStyles.title)}>{displayTitle}</h3>
        <p className={cn('text-muted', sizeStyles.description)}>{displayDescription}</p>
      </div>

      {/* Actions */}
      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
          {action && (
            <Button
              variant={action.variant ?? 'primary'}
              size={size === 'sm' ? 'sm' : 'md'}
              onClick={action.onClick}
              testId={`${testId}-action`}
            >
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="ghost"
              size={size === 'sm' ? 'sm' : 'md'}
              onClick={secondaryAction.onClick}
              testId={`${testId}-secondary-action`}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

// =============================================================================
// SPECIALIZED VARIANTS
// =============================================================================

export function NoOrdersEmptyState({
  onCreateOrder,
}: {
  onCreateOrder: () => void
}) {
  return (
    <EmptyState
      variant="no-orders"
      action={{
        label: 'Utworz zlecenie',
        onClick: onCreateOrder,
      }}
      testId="no-orders-empty-state"
    />
  )
}

export function NoResultsEmptyState({
  searchQuery,
  onClearSearch,
}: {
  searchQuery?: string
  onClearSearch?: () => void
}) {
  return (
    <EmptyState
      variant="no-results"
      description={
        searchQuery
          ? `Nie znaleziono wynikow dla "${searchQuery}".`
          : 'Nie znaleziono elementow pasujacych do kryteriow.'
      }
      action={
        onClearSearch
          ? {
              label: 'Wyczysc filtry',
              onClick: onClearSearch,
              variant: 'secondary',
            }
          : undefined
      }
      testId="no-results-empty-state"
    />
  )
}

export function NoCalendarOrdersEmptyState({ date }: { date?: string }) {
  return (
    <EmptyState
      variant="no-calendar"
      description={
        date
          ? `Brak zlecen na dzien ${date}.`
          : 'Brak zlecen na wybrany dzien.'
      }
      size="sm"
      testId="no-calendar-orders-empty-state"
    />
  )
}

export function ErrorEmptyState({
  onRetry,
  error,
}: {
  onRetry?: () => void
  error?: string
}) {
  return (
    <EmptyState
      variant="error"
      description={error ?? 'Nie udalo sie zaladowac danych. Sprobuj ponownie.'}
      action={
        onRetry
          ? {
              label: 'Sprobuj ponownie',
              onClick: onRetry,
              variant: 'secondary',
            }
          : undefined
      }
      testId="error-empty-state"
    />
  )
}
