export const ORDERS_V2_ACTIVITY_DESCRIPTIONS = ['Likwidacja', 'Remodeling'] as const

export type OrdersV2ActivityDescription = (typeof ORDERS_V2_ACTIVITY_DESCRIPTIONS)[number]

export function formatOrdersV2ActivityDescription(
  value: string | null | undefined,
  t: (key: string) => string,
): string {
  if (value === 'Likwidacja') return t('ordersV2.technical.activityDescriptionOptions.liquidation')
  if (value === 'Remodeling') return t('ordersV2.technical.activityDescriptionOptions.remodeling')
  return value?.trim() ?? ''
}
