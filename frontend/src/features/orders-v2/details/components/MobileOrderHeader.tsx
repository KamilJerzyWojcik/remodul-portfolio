import { ArrowLeft, MoreVertical, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../../../lib/utils'
import { Button } from '../../../../shared/ui/Button'
import { Badge } from '../../../../shared/ui/Badge'
import { OrderStepperCompact } from './OrderStepper'
import type { OrdersV2FormStage, OrdersV2PlanningCompletenessStatus } from '../../ordersV2Api'

export interface MobileOrderHeaderProps {
  /** Order ID for display */
  orderId: string
  /** Current stage */
  currentStage: OrdersV2FormStage
  /** Stage labels */
  stepperLabels: Record<OrdersV2FormStage, string>
  /** Planning status */
  status: OrdersV2PlanningCompletenessStatus
  /** Status label */
  statusLabel: string
  /** Back navigation URL */
  backUrl?: string
  /** WorkDocumentation page URL */
  workDocumentationUrl?: string
  /** Show workDocumentation link */
  showWorkDocumentationLink?: boolean
  /** Translation function */
  t: (key: string) => string
  /** Menu actions */
  onMenuClick?: () => void
  /** Class name */
  className?: string
}

function getStatusVariant(status: OrdersV2PlanningCompletenessStatus): 'success' | 'warning' | 'danger' | 'muted' {
  switch (status) {
    case 'Complete':
    case 'Invoiced':
      return 'success'
    case 'MissingEstimate':
    case 'ReadyToStartExecution':
    case 'AwaitingWorkDocumentationSeal':
    case 'AwaitingModernizationProtocol':
      return 'warning'
    case 'MissingDetails':
      return 'danger'
    default:
      return 'muted'
  }
}

export function MobileOrderHeader({
  orderId,
  currentStage,
  stepperLabels,
  status,
  statusLabel,
  backUrl = '/orders-v2',
  workDocumentationUrl,
  showWorkDocumentationLink = false,
  t,
  onMenuClick,
  className,
}: MobileOrderHeaderProps) {
  return (
    <header
      data-testid="mobile-order-header"
      className={cn(
        'sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80',
        className
      )}
    >
      {/* Top row: Navigation */}
      <div className="flex items-center justify-between px-3 py-2">
        <div className="flex items-center gap-2">
          <Link
            to={backUrl}
            className="flex items-center justify-center h-10 w-10 rounded-control hover:bg-panel transition-colors touch-target-44"
            aria-label={t('common.back')}
          >
            <ArrowLeft className="h-5 w-5 text-ink" />
          </Link>
          <div>
            <h1 className="text-sm font-semibold text-ink">
              {t('ordersV2.details.title')}
            </h1>
            <p className="text-xs text-muted">#{orderId.slice(0, 8)}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {showWorkDocumentationLink && workDocumentationUrl && (
            <Link
              to={workDocumentationUrl}
              className="flex items-center justify-center h-10 w-10 rounded-control hover:bg-panel transition-colors touch-target-44"
              aria-label={t('ordersV2.workDocumentation.openCta')}
            >
              <ExternalLink className="h-5 w-5 text-ink" />
            </Link>
          )}
          {onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              className="flex items-center justify-center h-10 w-10 rounded-control hover:bg-panel transition-colors touch-target-44"
              aria-label={t('common.menu')}
            >
              <MoreVertical className="h-5 w-5 text-ink" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom row: Status and progress */}
      <div className="flex items-center justify-between px-3 pb-2 gap-3">
        <Badge variant={getStatusVariant(status)} size="sm">
          {statusLabel}
        </Badge>
        <OrderStepperCompact
          currentStage={currentStage}
          labels={stepperLabels}
        />
      </div>
    </header>
  )
}

/**
 * Floating action button for mobile
 */
export function MobileFloatingAction({
  label,
  onClick,
  disabled = false,
  loading = false,
  className,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  loading?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-surface/95 backdrop-blur p-3 safe-area-inset-bottom',
        className
      )}
    >
      <Button
        onClick={onClick}
        disabled={disabled}
        loading={loading}
        fullWidth
        size="lg"
        className="touch-target-48"
        testId="mobile-floating-action"
      >
        {label}
      </Button>
    </div>
  )
}
