export function CheckboxField({
  label,
  hint,
  checked,
  onChange,
  testId,
  disabled,
  className,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
  testId?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <label
      data-testid={testId}
      className={[
        'flex gap-3 rounded-control border border-border bg-surface px-3 py-3 text-sm text-ink transition',
        disabled ? 'cursor-not-allowed opacity-70' : 'ui-checkbox-hover cursor-pointer',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        type="checkbox"
        className="ui-checkbox-accent ui-checkbox-focus mt-1 size-4 rounded border-border"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <div className="space-y-1">
        <div className="font-medium text-ink">{label}</div>
        {hint ? <div className="text-xs leading-5 text-muted">{hint}</div> : null}
      </div>
    </label>
  )
}
