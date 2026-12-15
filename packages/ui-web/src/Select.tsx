import React from 'react'

export function Select({
  label,
  hint,
  error,
  testId,
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  hint?: string
  error?: string
  testId?: string
}) {
  const describedBy: string[] = []
  const hintId = props.id ? `${props.id}-hint` : undefined
  const errorId = props.id ? `${props.id}-error` : undefined
  if (hint && hintId) {
    describedBy.push(hintId)
  }
  if (error && errorId) {
    describedBy.push(errorId)
  }

  return (
    <label className="block">
      <div className="mb-1 text-sm font-medium text-ink">{label}</div>
      <select
        data-testid={testId}
        aria-invalid={!!error}
        aria-describedby={describedBy.length ? describedBy.join(' ') : undefined}
        className={[
          'ui-form-control ui-field-focus',
          error ? 'ui-field-error' : 'border-border',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <div id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </div>
      ) : null}
      {error ? (
        <div id={errorId} className="ui-text-danger mt-1 text-xs">
          {error}
        </div>
      ) : null}
    </label>
  )
}
