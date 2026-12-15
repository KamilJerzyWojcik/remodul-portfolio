import { AlertTriangle, Check, ChevronRight, Loader2 } from 'lucide-react'

export type BottomBarAction = {
  id: string
  label: string
  variant: 'primary' | 'secondary' | 'danger' | 'success'
  disabled?: boolean
  loading?: boolean
  icon?: 'check' | 'next' | 'warning'
  onClick: () => void
}

export interface MobileWorkDocumentationBottomBarProps {
  primaryAction?: BottomBarAction
  secondaryAction?: BottomBarAction
  infoText?: string
  testId?: string
}

const variantStyles = {
  primary: 'bg-primary hover:bg-primary/90 text-white',
  secondary: 'bg-slate-100 hover:bg-slate-200 text-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-slate-100',
  danger: 'bg-red-500 hover:bg-red-600 text-white',
  success: 'bg-emerald-500 hover:bg-emerald-600 text-white',
}

const iconComponents = {
  check: Check,
  next: ChevronRight,
  warning: AlertTriangle,
}

export function MobileWorkDocumentationBottomBar({
  primaryAction,
  secondaryAction,
  infoText,
  testId = 'mobile-work-documentation-bottom-bar',
}: MobileWorkDocumentationBottomBarProps) {
  return (
    <div
      data-testid={testId}
      className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-slate-200 bg-white px-4 pt-3 dark:border-slate-700 dark:bg-slate-900"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
    >
      {infoText && (
        <p className="mb-3 text-center text-xs text-slate-500 dark:text-slate-400">{infoText}</p>
      )}

      <div className="flex flex-col gap-2">
        {primaryAction && (
          <button
            type="button"
            data-testid={`${testId}-primary`}
            onClick={primaryAction.onClick}
            disabled={primaryAction.disabled || primaryAction.loading}
            className={`
              flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition-all
              disabled:opacity-50 disabled:cursor-not-allowed
              active:scale-[0.98]
              ${variantStyles[primaryAction.variant]}
            `}
          >
            {primaryAction.loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : primaryAction.icon ? (
              (() => {
                const Icon = iconComponents[primaryAction.icon]
                return <Icon className="h-5 w-5" />
              })()
            ) : null}
            {primaryAction.label}
          </button>
        )}

        {secondaryAction && (
          <button
            type="button"
            data-testid={`${testId}-secondary`}
            onClick={secondaryAction.onClick}
            disabled={secondaryAction.disabled || secondaryAction.loading}
            className={`
              flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all
              disabled:opacity-50 disabled:cursor-not-allowed
              active:scale-[0.98]
              ${variantStyles[secondaryAction.variant]}
            `}
          >
            {secondaryAction.loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : secondaryAction.icon ? (
              (() => {
                const Icon = iconComponents[secondaryAction.icon]
                return <Icon className="h-4 w-4" />
              })()
            ) : null}
            {secondaryAction.label}
          </button>
        )}
      </div>
    </div>
  )
}

// Spacer component to prevent content from being hidden behind the bottom bar
export function MobileWorkDocumentationBottomBarSpacer() {
  return <div className="h-36" aria-hidden="true" />
}
