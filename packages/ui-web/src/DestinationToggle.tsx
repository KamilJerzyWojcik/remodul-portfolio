import React from 'react'
import { cn } from './utils.js'

export type DestinationToggleValue = 'warehouse' | 'disposal'

export interface DestinationToggleProps {
  value: DestinationToggleValue
  disabled?: boolean
  warehouseLabel?: string
  disposalLabel?: string
  ariaLabel?: string
  testId?: string
  className?: string
  onChange: (next: DestinationToggleValue) => void
}

export function DestinationToggle({
  value,
  disabled,
  warehouseLabel = 'Do magazynu',
  disposalLabel = 'Utylizacja',
  ariaLabel,
  testId,
  className,
  onChange,
}: DestinationToggleProps) {
  const isWarehouse = value === 'warehouse'

  function handleToggle() {
    if (disabled) return
    onChange(isWarehouse ? 'disposal' : 'warehouse')
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      if (!disabled && isWarehouse === false) onChange('warehouse')
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (!disabled && isWarehouse === true) onChange('disposal')
    }
  }

  return (
    <button
      type="button"
      role="switch"
      data-testid={testId}
      aria-checked={isWarehouse}
      aria-label={ariaLabel ?? (isWarehouse ? warehouseLabel : disposalLabel)}
      disabled={disabled}
      onClick={handleToggle}
      onKeyDown={handleKeyDown}
      className={cn(
        'ui-focus-ring inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50',
        isWarehouse
          ? 'border-primary/40 bg-primary/15 text-primary'
          : 'border-warning/40 bg-warning/15 text-warning',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'inline-block h-2 w-2 rounded-full transition-transform duration-200',
          isWarehouse ? 'bg-primary translate-x-0' : 'bg-warning translate-x-0',
        )}
      />
      <span>{isWarehouse ? warehouseLabel : disposalLabel}</span>
    </button>
  )
}
