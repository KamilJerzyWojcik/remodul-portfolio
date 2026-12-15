import React, { useEffect, useRef } from 'react'

export function TextareaAutoGrow({
  label,
  hint,
  error,
  testId,
  className,
  minRows = 3,
  maxHeight = 320,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  hint?: string
  error?: string
  testId?: string
  minRows?: number
  maxHeight?: number
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const describedBy: string[] = []
  const hintId = props.id ? `${props.id}-hint` : undefined
  const errorId = props.id ? `${props.id}-error` : undefined
  if (hint && hintId) {
    describedBy.push(hintId)
  }
  if (error && errorId) {
    describedBy.push(errorId)
  }

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) {
      return
    }

    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [props.value, maxHeight])

  return (
    <label className="block">
      <div className="mb-1 text-sm font-medium text-ink">{label}</div>
      <textarea
        ref={textareaRef}
        rows={minRows}
        data-testid={testId}
        aria-invalid={!!error}
        aria-describedby={describedBy.length ? describedBy.join(' ') : undefined}
        className={[
          'ui-form-control ui-field-focus',
          'resize-none',
          error ? 'ui-field-error' : 'border-border',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />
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
