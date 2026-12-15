import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from './utils.js'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'outline'
  | 'default'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  fullWidth?: boolean
  testId?: string
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white hover:brightness-105 active:brightness-95',
  default: 'bg-primary text-white hover:brightness-105 active:brightness-95',
  secondary: 'border border-border bg-surface-2 text-ink hover:bg-panel active:bg-surface-2',
  outline: 'border border-border bg-transparent text-ink hover:bg-surface-2 active:bg-panel',
  ghost: 'text-ink hover:bg-surface-2 active:bg-panel',
  danger: 'bg-danger-accent text-white hover:brightness-105 active:brightness-95',
  success: 'bg-success-accent text-white hover:brightness-105 active:brightness-95',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2.5',
  icon: 'h-10 w-10 p-0',
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    leftIcon,
    rightIcon,
    fullWidth = false,
    testId,
    className,
    disabled,
    children,
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading

  return (
    <button
      ref={ref}
      data-testid={testId}
      disabled={isDisabled}
      className={cn(
        'ui-focus-ring inline-flex items-center justify-center rounded-control font-semibold transition',
        'focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
        variantStyles[variant],
        sizeStyles[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  )
})

export function IconButton({
  icon,
  label,
  ...props
}: Omit<ButtonProps, 'leftIcon' | 'rightIcon' | 'children'> & {
  icon: React.ReactNode
  label: string
}) {
  return (
    <Button size="icon" aria-label={label} {...props}>
      {icon}
    </Button>
  )
}
