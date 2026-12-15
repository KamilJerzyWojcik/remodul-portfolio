import { useState, useCallback, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'
import { readStorageRaw, writeStorageRaw } from '../services/localStorageService'

export interface CollapsibleSectionProps {
  /** Unique identifier for localStorage persistence */
  id: string
  /** Section title */
  title: string
  /** Optional subtitle or status text */
  subtitle?: string
  /** Content to render when expanded */
  children: ReactNode
  /** Default expanded state (used if no localStorage value exists) */
  defaultExpanded?: boolean
  /** Force expanded state (overrides localStorage) */
  forceExpanded?: boolean
  /** Disable collapse functionality */
  disabled?: boolean
  /** Visual variant */
  variant?: 'default' | 'highlighted' | 'muted' | 'warning'
  /** Test ID for automation */
  testId?: string
  /** Optional badge content */
  badge?: ReactNode
  /** Optional right-side actions */
  actions?: ReactNode
  /** Callback when expand state changes */
  onExpandedChange?: (expanded: boolean) => void
  /** Class name for wrapper */
  className?: string
}

const STORAGE_KEY_PREFIX = 'remodul_section_'

function getStoredState(id: string): boolean | null {
  const stored = readStorageRaw(`${STORAGE_KEY_PREFIX}${id}`)
  if (stored === null) return null
  return stored === 'true'
}

function setStoredState(id: string, expanded: boolean): void {
  writeStorageRaw(`${STORAGE_KEY_PREFIX}${id}`, String(expanded))
}

const variantStyles: Record<NonNullable<CollapsibleSectionProps['variant']>, string> = {
  default: 'border-border bg-surface',
  highlighted: 'border-primary/40 bg-primary/5',
  muted: 'border-border bg-surface-2',
  warning: 'border-warning-border bg-warning-surface',
}

const variantHeaderStyles: Record<NonNullable<CollapsibleSectionProps['variant']>, string> = {
  default: 'hover:bg-panel',
  highlighted: 'hover:bg-primary/10',
  muted: 'hover:bg-surface',
  warning: 'hover:bg-warning-surface-2',
}

export function CollapsibleSection({
  id,
  title,
  subtitle,
  children,
  defaultExpanded = true,
  forceExpanded,
  disabled = false,
  variant = 'default',
  testId,
  badge,
  actions,
  onExpandedChange,
  className,
}: CollapsibleSectionProps) {
  const [internalExpanded, setInternalExpanded] = useState(() => {
    const stored = getStoredState(id)
    return stored !== null ? stored : defaultExpanded
  })
  const isExpanded = forceExpanded ?? internalExpanded

  const toggle = useCallback(() => {
    if (disabled || forceExpanded !== undefined) return
    
    setInternalExpanded((prev) => {
      const next = !prev
      setStoredState(id, next)
      onExpandedChange?.(next)
      return next
    })
  }, [disabled, forceExpanded, id, onExpandedChange])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        toggle()
      }
    },
    [toggle]
  )

  const ChevronIcon = isExpanded ? ChevronDown : ChevronRight

  return (
    <section
      data-testid={testId}
      data-expanded={isExpanded}
      className={cn(
        'rounded-surface border transition-colors',
        variantStyles[variant],
        className
      )}
    >
      {/* Header - always visible */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={isExpanded}
        aria-controls={`${id}-content`}
        onClick={toggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex items-center justify-between gap-3 p-4 transition-colors',
          !disabled && 'cursor-pointer',
          !disabled && variantHeaderStyles[variant],
          disabled && 'cursor-default'
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          {!disabled && (
            <ChevronIcon
              className="h-5 w-5 flex-shrink-0 text-muted transition-transform"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-ink truncate">{title}</h3>
              {badge}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-xs text-muted truncate">{subtitle}</p>
            )}
          </div>
        </div>
        
        {actions && (
          <div
            className="flex items-center gap-2 flex-shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {actions}
          </div>
        )}
      </div>

      {/* Content - conditionally rendered */}
      {isExpanded && (
        <div
          id={`${id}-content`}
          className="border-t border-border px-4 pb-4 pt-3"
        >
          {children}
        </div>
      )}
    </section>
  )
}

/**
 * Hook to manage multiple collapsible sections with smart defaults
 * based on order stage
 */
export function useCollapsibleSections(
  currentStage: string,
  sectionStages: Record<string, string>
) {
  const getSectionDefaults = useCallback(
    (sectionId: string): { defaultExpanded: boolean; variant: CollapsibleSectionProps['variant'] } => {
      const sectionStage = sectionStages[sectionId]
      
      // Current stage section is always expanded and highlighted
      if (sectionStage === currentStage) {
        return { defaultExpanded: true, variant: 'highlighted' }
      }
      
      // Completed stages are collapsed and muted
      const stageOrder = ['Inicjalizacja', 'ZbieranieInformacji', 'WRealizacji', 'WystawianieFaktury']
      const currentIndex = stageOrder.indexOf(currentStage)
      const sectionIndex = stageOrder.indexOf(sectionStage)
      
      if (sectionIndex < currentIndex) {
        return { defaultExpanded: false, variant: 'muted' }
      }
      
      // Future stages are collapsed but default styled
      return { defaultExpanded: false, variant: 'default' }
    },
    [currentStage, sectionStages]
  )

  return { getSectionDefaults }
}
