import type { TFunction } from '../../i18n/I18nProvider'

const CLIENT_WAREHOUSE_TAG_VALUES = new Set([
  'Magazyn klienta',
  'Client warehouse',
  'Склад клієнта',
])

export function getWarehousemanObjectTagText(t: TFunction, tag: string): string {
  if (CLIENT_WAREHOUSE_TAG_VALUES.has(tag.trim())) {
    return t('warehousemanTasks.object.clientWarehouseTag')
  }

  return tag
}
