import { Link } from 'react-router-dom'
import { MapPin, ExternalLink, Clock, Loader2 } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { Badge } from '../../../shared/ui/Badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../shared/ui/Dialog'
import { Skeleton } from '../../../shared/ui/Skeleton'
import type { OrdersV2CoordinatorPlannerItem, OrdersV2State } from '../ordersV2Api'
import { CoordinatorPlannerActionCard } from './CoordinatorPlannerActionCard'
import type { CoordinatorPlannerDetailsVm } from './coordinatorPlannerDetailsVm'

interface CoordinatorPlannerDetailsProps {
  t: (key: string) => string
  order: OrdersV2State | null
  previewItem: OrdersV2CoordinatorPlannerItem | null
  detailsVm: CoordinatorPlannerDetailsVm
  loading: boolean
  onPrimaryAction: () => void
}

interface CoordinatorPlannerDetailsContentProps extends CoordinatorPlannerDetailsProps {
  className?: string
  reserveCloseButtonSpace?: boolean
}

interface CoordinatorPlannerDetailsDialogProps extends CoordinatorPlannerDetailsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CoordinatorPlannerDetailsDialog({
  open,
  onOpenChange,
  ...contentProps
}: CoordinatorPlannerDetailsDialogProps) {
  const titleLabel = contentProps.order?.orderNumber
    ?? contentProps.previewItem?.orderNumber
    ?? contentProps.t('ordersV2.coordinatorPlanner.detailsEmpty')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="orders-v2-coordinator-planner-details-modal"
        className="max-h-[86vh] w-[calc(100vw-2rem)] !max-w-3xl overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">
          {contentProps.t('ordersV2.details.title')} {titleLabel}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {contentProps.order?.location
            ?? contentProps.previewItem?.locationLabel
            ?? contentProps.t('ordersV2.coordinatorPlanner.detailsEmpty')}
        </DialogDescription>
        <CoordinatorPlannerDetailsContent
          {...contentProps}
          reserveCloseButtonSpace
          className="max-h-[86vh] overflow-y-auto rounded-surface"
        />
      </DialogContent>
    </Dialog>
  )
}

export function CoordinatorPlannerDetailsSidebar(props: CoordinatorPlannerDetailsProps) {
  return (
    <CoordinatorPlannerDetailsContent
      {...props}
      className="rounded-control border border-border xl:sticky xl:top-4 xl:self-start"
    />
  )
}

export function CoordinatorPlannerDetailsContent({
  t,
  order,
  previewItem,
  detailsVm,
  loading,
  onPrimaryAction,
  className,
  reserveCloseButtonSpace = false,
}: CoordinatorPlannerDetailsContentProps) {
  const orderLabel = order?.orderNumber ?? previewItem?.orderNumber ?? ''
  const locationLabel = order?.location ?? previewItem?.locationLabel ?? ''
  const targetOrderId = order?.orderId ?? previewItem?.orderId ?? ''

  // Empty state
  if (!order && !previewItem && !loading) {
    return (
      <div
        data-testid="orders-v2-coordinator-planner-details"
        className={cn('bg-surface p-6', className)}
      >
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="h-12 w-12 rounded-full bg-surface-2 flex items-center justify-center mb-3">
            <Clock className="h-6 w-6 text-muted" />
          </div>
          <p className="text-sm font-medium text-muted">
            {t('ordersV2.coordinatorPlanner.detailsEmpty')}
          </p>
          <p className="text-xs text-muted/70 mt-1">
            Kliknij na zlecenie, aby zobaczyc szczegoly
          </p>
        </div>
      </div>
    )
  }

  // Loading skeleton
  if (loading && !previewItem) {
    return (
      <div
        data-testid="orders-v2-coordinator-planner-details"
        aria-busy="true"
        className={cn('bg-surface p-5', className)}
      >
        <div className="space-y-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
          <div className="pt-4 border-t border-border space-y-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="orders-v2-coordinator-planner-details"
      aria-busy={loading}
      className={cn('overflow-hidden bg-surface', className)}
    >
      {/* Header section */}
      <div className="relative bg-gradient-to-br from-primary/5 to-transparent p-5 border-b border-border">
        {loading && (
          <div className="absolute right-3 top-3">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          </div>
        )}

        <div className={cn('space-y-3', reserveCloseButtonSpace && 'pr-12')}>
          <Badge variant="muted" size="sm" className="text-[10px]">
            {t('ordersV2.details.title')}
          </Badge>

          <h2 
            className="text-xl font-bold text-ink leading-tight break-words"
            data-testid="orders-v2-coordinator-planner-focus-summary"
          >
            {orderLabel}
          </h2>

          {locationLabel && (
            <div className="flex items-start gap-2 text-sm text-muted">
              <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="line-clamp-2">{locationLabel}</span>
            </div>
          )}

          <Link
            to={`/orders-v2/orders/${targetOrderId}`}
            data-testid="orders-v2-coordinator-planner-open-order"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <ExternalLink className="h-4 w-4" />
            {t('ordersV2.coordinatorPlanner.openOrder')}
          </Link>
        </div>
      </div>

      {/* Action section */}
      {order && detailsVm.action && (
        <div className={`p-5 space-y-4 transition-opacity duration-150 ${loading ? 'opacity-70' : 'opacity-100'}`}>
          <CoordinatorPlannerActionCard
            action={detailsVm.action}
            t={t}
            onPrimaryAction={onPrimaryAction}
            compact={false}
          />
        </div>
      )}

      {/* Preview-only state (no full order loaded yet) */}
      {!order && previewItem && (
        <div className="p-5">
          <p className="text-sm text-muted">
            Ladowanie szczegolowych danych...
          </p>
        </div>
      )}
    </div>
  )
}
