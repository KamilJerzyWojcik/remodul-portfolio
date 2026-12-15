import { Link } from 'react-router-dom'
import { ExternalLink, MapPin, Clock, User } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '../../../shared/ui/Sheet'
import { Button } from '../../../shared/ui/Button'
import { Badge } from '../../../shared/ui/Badge'
import { Skeleton } from '../../../shared/ui/Skeleton'
import type { OrdersV2CoordinatorPlannerItem, OrdersV2State } from '../ordersV2Api'
import { CoordinatorPlannerActionCard } from './CoordinatorPlannerActionCard'
import type { CoordinatorPlannerDetailsVm } from './coordinatorPlannerDetailsVm'

interface CoordinatorPlannerOrderSheetProps {
  t: (key: string) => string
  open: boolean
  onOpenChange: (open: boolean) => void
  order: OrdersV2State | null
  previewItem: OrdersV2CoordinatorPlannerItem | null
  detailsVm: CoordinatorPlannerDetailsVm
  loading: boolean
  onPrimaryAction: () => void
}

export function CoordinatorPlannerOrderSheet({
  t,
  open,
  onOpenChange,
  order,
  previewItem,
  detailsVm,
  loading,
  onPrimaryAction,
}: CoordinatorPlannerOrderSheetProps) {
  const orderLabel = order?.orderNumber ?? previewItem?.orderNumber ?? ''
  const locationLabel = order?.location ?? previewItem?.locationLabel ?? ''
  const targetOrderId = order?.orderId ?? previewItem?.orderId ?? ''

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[85vh] overflow-y-auto rounded-t-2xl"
      >
        {loading ? (
          <OrderSheetSkeleton />
        ) : !order && !previewItem ? (
          <div className="flex h-40 items-center justify-center">
            <p className="text-sm text-muted">
              {t('ordersV2.coordinatorPlanner.detailsEmpty')}
            </p>
          </div>
        ) : (
          <>
            <SheetHeader className="text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <SheetTitle className="text-xl font-semibold">
                    {orderLabel}
                  </SheetTitle>
                  <SheetDescription className="mt-1 flex items-center gap-2">
                    <MapPin className="h-4 w-4 flex-shrink-0" />
                    <span>{locationLabel}</span>
                  </SheetDescription>
                </div>
                <Link
                  to={`/orders-v2/orders/${targetOrderId}`}
                  className="flex-shrink-0"
                  onClick={() => onOpenChange(false)}
                >
                  <Button variant="outline" size="sm">
                    <ExternalLink className="mr-1.5 h-4 w-4" />
                    {t('ordersV2.coordinatorPlanner.openOrder')}
                  </Button>
                </Link>
              </div>
            </SheetHeader>

            <div className="mt-6 space-y-6">
              {order && detailsVm.action && (
                <CoordinatorPlannerActionCard
                  action={detailsVm.action}
                  t={t}
                  onPrimaryAction={() => {
                    onPrimaryAction()
                    onOpenChange(false)
                  }}
                  compact
                />
              )}

              {/* Quick info badges */}
              {previewItem && !order && (
                <div className="flex flex-wrap gap-2">
                  {previewItem.timeWindowLabel && (
                    <Badge variant="outline" className="gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {previewItem.timeWindowLabel}
                    </Badge>
                  )}
                  {previewItem.foremanLabel && (
                    <Badge variant="outline" className="gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      {previewItem.foremanLabel}
                    </Badge>
                  )}
                </div>
              )}
            </div>

            <SheetFooter className="mt-6 flex-col gap-2 sm:flex-col">
              <Link
                to={`/orders-v2/orders/${targetOrderId}`}
                className="w-full"
                onClick={() => onOpenChange(false)}
              >
                <Button variant="default" fullWidth className="touch-target-48">
                  {t('ordersV2.coordinatorPlanner.openOrderDetails')}
                  <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Button
                variant="outline"
                fullWidth
                onClick={() => onOpenChange(false)}
                className="touch-target-48"
              >
                {t('common.close')}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function OrderSheetSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-20 w-full rounded-lg" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-12 flex-1" />
        <Skeleton className="h-12 flex-1" />
      </div>
    </div>
  )
}
