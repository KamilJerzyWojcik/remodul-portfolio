import React, { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from './utils.js'

export type QuantityStepperSize = 'sm' | 'md'

export interface QuantityStepperProps {
  value: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  size?: QuantityStepperSize
  decrementLabel?: string
  incrementLabel?: string
  inputAriaLabel?: string
  inputTestId?: string
  decrementTestId?: string
  incrementTestId?: string
  className?: string
  onChange: (next: number) => void
}

const sizeClasses: Record<QuantityStepperSize, { button: string; input: string }> = {
  sm: { button: 'h-9 w-9', input: 'h-9 w-16' },
  md: { button: 'h-10 w-10', input: 'h-10 w-16' },
}

export function QuantityStepper({
  value,
  min = 1,
  max = 99,
  step = 1,
  disabled,
  size = 'md',
  decrementLabel = 'Zmniejsz',
  incrementLabel = 'Zwieksz',
  inputAriaLabel = 'Ilość',
  inputTestId,
  decrementTestId,
  incrementTestId,
  className,
  onChange,
}: QuantityStepperProps) {
  const [rawText, setRawText] = useState<string>(String(value))

  useEffect(() => {
    setRawText(String(value))
  }, [value])

  const dimensions = sizeClasses[size]

  function commit(next: number) {
    const clamped = Math.max(min, Math.min(max, Math.trunc(next) || min))
    if (clamped !== value) onChange(clamped)
    setRawText(String(clamped))
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    setRawText(next)
    if (next === '') return
    const parsed = Number(next)
    if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return

    const clamped = Math.max(min, Math.min(max, Math.trunc(parsed) || min))
    if (clamped !== value) onChange(clamped)
  }

  function handleInputBlur() {
    if (rawText === '') {
      setRawText(String(value))
      return
    }
    const parsed = Number(rawText)
    if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
      setRawText(String(value))
      return
    }
    const clamped = Math.max(min, Math.min(max, Math.trunc(parsed) || min))
    if (clamped !== value) onChange(clamped)
    setRawText(String(clamped))
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <button
        type="button"
        data-testid={decrementTestId}
        className={cn(
          'ui-focus-ring flex items-center justify-center rounded-control border border-border bg-surface text-ink transition active:scale-95 disabled:opacity-50 disabled:active:scale-100',
          dimensions.button,
        )}
        disabled={disabled || value <= min}
        aria-label={decrementLabel}
        onClick={() => commit(value - step)}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        data-testid={inputTestId}
        className={cn(
          'ui-field-focus ui-number-input rounded-control border border-border bg-surface text-center text-sm font-semibold text-ink outline-none',
          dimensions.input,
        )}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={rawText}
        disabled={disabled}
        aria-label={inputAriaLabel}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onChange={handleInputChange}
        onBlur={handleInputBlur}
      />
      <button
        type="button"
        data-testid={incrementTestId}
        className={cn(
          'ui-focus-ring flex items-center justify-center rounded-control border border-border bg-surface text-ink transition active:scale-95 disabled:opacity-50 disabled:active:scale-100',
          dimensions.button,
        )}
        disabled={disabled || value >= max}
        aria-label={incrementLabel}
        onClick={() => commit(value + step)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
