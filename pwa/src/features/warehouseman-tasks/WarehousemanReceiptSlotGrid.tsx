import { Camera, CheckCircle2, ImageIcon, LockKeyhole } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { WarehousemanAuthenticatedPreviewImage } from './WarehousemanAuthenticatedPreviewImage'
import {
  getWarehousemanReceiptSlotLabel,
  type WarehousemanReceiptSlotKey,
  type WarehousemanReceiptSlotVm,
} from './warehousemanReceiptSlots'

export function WarehousemanReceiptSlotGrid({
  isReady,
  slots,
  onSlotClick,
}: {
  isReady: boolean
  slots: WarehousemanReceiptSlotVm[]
  onSlotClick: (slotKey: WarehousemanReceiptSlotKey, isComplete: boolean) => void
}) {
  const { t } = useI18n()

  return (
    <section data-testid="pwa-warehouseman-receipt-slots" className="grid gap-3">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-ink">{t('warehousemanTasks.object.receiptSlotsTitle')}</h2>
        <p className="text-sm text-muted">{t('warehousemanTasks.object.receiptSlotsBody')}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {slots.map((slot) => {
          const label = getWarehousemanReceiptSlotLabel(t, slot.slotKey)
          const isLocked = !isReady && !slot.isComplete

          return (
            <button
              key={slot.slotKey}
              type="button"
              data-testid={`pwa-warehouseman-receipt-slot-${slot.slotKey}`}
              disabled={isLocked}
              className={[
                'ui-focus-ring group min-h-44 rounded-surface border p-2 text-left transition focus-visible:outline-none',
                isLocked ? 'cursor-not-allowed opacity-70' : '',
                slot.isComplete
                  ? 'border-success-border bg-success-surface text-success-ink hover:brightness-[0.98]'
                  : 'border-border bg-surface text-ink hover:bg-panel',
              ].join(' ')}
              onClick={() => onSlotClick(slot.slotKey, slot.isComplete)}
            >
              <div className="flex h-full flex-col gap-3">
                {slot.isComplete ? (
                  <WarehousemanAuthenticatedPreviewImage
                    previewUrl={slot.previewUrl}
                    alt={label}
                    className="aspect-[4/3] w-full rounded-2xl border border-success-border object-cover"
                    placeholderClassName="flex aspect-[4/3] items-center justify-center rounded-2xl border border-success-border bg-surface/70 text-success-ink"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center rounded-2xl border border-dashed border-border bg-surface-2 text-muted">
                    {isLocked ? <LockKeyhole className="h-8 w-8" /> : <ImageIcon className="h-8 w-8" />}
                  </div>
                )}
                <div className="flex min-h-16 flex-1 flex-col justify-between gap-2 px-1 pb-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold leading-5">{label}</p>
                    {slot.isComplete ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : isLocked ? (
                      <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                    ) : (
                      <Camera className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-muted">
                    {isLocked
                      ? t('warehousemanTasks.object.slotLockedHint')
                      : slot.isComplete
                        ? t('warehousemanTasks.object.slotCompleteHint')
                        : t('warehousemanTasks.object.slotOpenHint')}
                  </p>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
