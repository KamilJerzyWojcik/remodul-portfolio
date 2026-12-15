import type { TFunction } from '../../i18n/I18nProvider'
import type { WarehousemanObjectDetail, WarehousemanReceiptSlot, WarehousemanTaskDetails } from './warehousemanTaskTypes'

export const WAREHOUSEMAN_RECEIPT_SLOT_KEYS = ['front', 'left', 'right', 'back', 'nameplate'] as const

export type WarehousemanReceiptSlotKey = typeof WAREHOUSEMAN_RECEIPT_SLOT_KEYS[number]

export type WarehousemanReceiptSlotVm = WarehousemanReceiptSlot & {
  slotKey: WarehousemanReceiptSlotKey
  index: number
  isComplete: boolean
}

export type WarehousemanTranslate = TFunction

export function isWarehousemanReceiptSlotKey(value: string | undefined): value is WarehousemanReceiptSlotKey {
  return WAREHOUSEMAN_RECEIPT_SLOT_KEYS.some((slotKey) => slotKey === value)
}

export function isWarehousemanReceiptSlotComplete(slot: WarehousemanReceiptSlot): boolean {
  return Boolean(slot.mediaId) || slot.status === 'complete'
}

export function buildWarehousemanReceiptSlots(slots: WarehousemanReceiptSlot[]): WarehousemanReceiptSlotVm[] {
  const byKey = new Map(slots.map((slot) => [slot.slotKey, slot]))

  return WAREHOUSEMAN_RECEIPT_SLOT_KEYS.map((slotKey, index) => {
    const slot = byKey.get(slotKey) ?? {
      slotKey,
      mediaId: null,
      previewUrl: null,
      status: 'empty',
      completedAt: null,
    }

    return {
      ...slot,
      slotKey,
      index,
      isComplete: isWarehousemanReceiptSlotComplete(slot),
    }
  })
}

export function getWarehousemanReceiptSlotLabel(t: WarehousemanTranslate, slotKey: WarehousemanReceiptSlotKey): string {
  return t(`warehousemanTasks.object.slots.${slotKey}`)
}

export function getWarehousemanReceiptProgressText(t: WarehousemanTranslate, detail: WarehousemanObjectDetail): string {
  return t('warehousemanTasks.object.receiptProgress')
    .replace('{completed}', detail.warehouseReceiptSeries.completedSlots.toString())
    .replace('{total}', detail.warehouseReceiptSeries.totalSlots.toString())
}

export function getNextMissingWarehousemanReceiptSlot(
  slots: WarehousemanReceiptSlotVm[],
  afterSlotKey?: WarehousemanReceiptSlotKey,
): WarehousemanReceiptSlotVm | null {
  const startIndex = afterSlotKey
    ? WAREHOUSEMAN_RECEIPT_SLOT_KEYS.findIndex((slotKey) => slotKey === afterSlotKey) + 1
    : 0

  return slots.slice(Math.max(0, startIndex)).find((slot) => !slot.isComplete) ?? null
}

export function getWarehousemanReceiptSlotProgress(slotKey: WarehousemanReceiptSlotKey): string {
  const index = WAREHOUSEMAN_RECEIPT_SLOT_KEYS.findIndex((candidate) => candidate === slotKey)
  return `${index + 1}/${WAREHOUSEMAN_RECEIPT_SLOT_KEYS.length}`
}

export function buildWarehousemanObjectPath(orderId: string, objectId: string): string {
  return `/tasks/${orderId}/objects/${objectId}`
}

export function buildWarehousemanReceiptSlotPath(
  orderId: string,
  objectId: string,
  slotKey: WarehousemanReceiptSlotKey,
): string {
  return `${buildWarehousemanObjectPath(orderId, objectId)}/receipt/${slotKey}`
}

export function findNextWarehousemanObject(
  orderDetails: WarehousemanTaskDetails | undefined,
  currentObjectId: string,
) {
  const objects = orderDetails?.objects ?? []
  if (objects.length === 0) {
    return null
  }

  const currentIndex = objects.findIndex((object) => object.objectId === currentObjectId)
  const orderedCandidates = currentIndex >= 0
    ? [...objects.slice(currentIndex + 1), ...objects.slice(0, currentIndex)]
    : objects

  return orderedCandidates.find((object) => (
    object.objectId !== currentObjectId
    && object.receiptSeriesStatus !== 'complete'
    && object.warehouseReceiptGateStatus !== 'blocked'
  ))
    ?? orderedCandidates.find((object) => object.objectId !== currentObjectId && object.receiptSeriesStatus !== 'complete')
    ?? null
}
