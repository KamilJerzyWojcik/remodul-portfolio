import React from 'react'
import type { UiTone } from './tone.js'
import { getToneClassName } from './tone.js'
import { cn } from './utils.js'

export type CalloutRole = 'alert' | 'status' | 'none'

export interface CalloutProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'role'> {
  tone?: UiTone
  role?: CalloutRole
  testId?: string
}

// Visual callout with optional semantics. It is neutral by default and only
// exposes `role` when a screen explicitly opts into alert/status behavior.
export const Callout = React.forwardRef<HTMLDivElement, CalloutProps>(function Callout(
  { tone = 'info', role = 'none', className, testId, ...props },
  ref,
) {
  const resolvedRole = role === 'none' ? undefined : role

  return (
    <div
      ref={ref}
      role={resolvedRole}
      data-testid={testId}
      className={cn('rounded-control border px-4 py-3', getToneClassName(tone), 'tone-alert', className)}
      {...props}
    />
  )
})
