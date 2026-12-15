import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../../../shared/ui/Button'

export type BannerVariant = 'success' | 'warning' | 'info' | 'danger'

export interface BannerAction {
  label: string
  onClick: () => void
  variant?: 'primary' | 'secondary'
  disabled?: boolean
  testId?: string
}

interface WorkDocumentationStatusBannerProps {
  variant: BannerVariant
  title: string
  description?: string
  items?: string[]
  actions?: BannerAction[]
  expandable?: boolean
  defaultExpanded?: boolean
  testId?: string
  className?: string
}

const variantStyles: Record<BannerVariant, { container: string; icon: string; title: string; text: string }> = {
  success: {
    container: 'bg-emerald-100 border-emerald-400 shadow-sm dark:bg-emerald-950 dark:border-emerald-700',
    icon: 'text-emerald-600 dark:text-emerald-400',
    title: 'text-emerald-900 dark:text-emerald-100',
    text: 'text-emerald-800 dark:text-emerald-200',
  },
  warning: {
    container: 'bg-amber-100 border-amber-400 shadow-sm dark:bg-amber-950 dark:border-amber-700',
    icon: 'text-amber-600 dark:text-amber-400',
    title: 'text-amber-900 dark:text-amber-100',
    text: 'text-amber-800 dark:text-amber-200',
  },
  info: {
    container: 'bg-sky-100 border-sky-400 shadow-sm dark:bg-sky-950 dark:border-sky-700',
    icon: 'text-sky-600 dark:text-sky-400',
    title: 'text-sky-900 dark:text-sky-100',
    text: 'text-sky-800 dark:text-sky-200',
  },
  danger: {
    container: 'bg-red-100 border-red-400 shadow-sm dark:bg-red-950 dark:border-red-700',
    icon: 'text-red-600 dark:text-red-400',
    title: 'text-red-900 dark:text-red-100',
    text: 'text-red-800 dark:text-red-200',
  },
}

const variantIcons = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Info,
  danger: AlertCircle,
}

export function WorkDocumentationStatusBanner({
  variant,
  title,
  description,
  items = [],
  actions = [],
  expandable = false,
  defaultExpanded = true,
  testId,
  className = '',
}: WorkDocumentationStatusBannerProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const styles = variantStyles[variant]
  const Icon = variantIcons[variant]

  const hasContent = description || items.length > 0

  return (
    <div
      data-testid={testId}
      className={`rounded-xl border-2 ${styles.container} ${className}`}
    >
      <div className="flex items-start justify-between gap-4 p-4">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.icon}`} />
          <div className="space-y-1">
            <h3 className={`font-semibold ${styles.title}`}>{title}</h3>
            {hasContent && (!expandable || isExpanded) && (
              <div className="space-y-2">
                {description && (
                  <p className={`text-sm ${styles.text}`}>{description}</p>
                )}
                {items.length > 0 && (
                  <ul className={`space-y-1 text-sm ${styles.text}`}>
                    {items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {actions.map((action, i) => (
            <Button
              key={i}
              type="button"
              variant={action.variant === 'secondary' ? 'secondary' : 'primary'}
              onClick={action.onClick}
              disabled={action.disabled}
              testId={action.testId}
            >
              {action.label}
            </Button>
          ))}
          
          {expandable && hasContent && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className={`rounded-lg p-1.5 transition hover:bg-black/5 dark:hover:bg-white/5 ${styles.icon}`}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
