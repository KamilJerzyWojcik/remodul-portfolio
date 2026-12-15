import { OrdersV2PersonnelDirectory } from './personnel/OrdersV2PersonnelDirectory'
import { ordersV2PartnersPersonnelConfig } from './personnel/ordersV2PersonnelDirectoryConfigs'

export function OrdersV2PartnersPage() {
  return <OrdersV2PersonnelDirectory config={ordersV2PartnersPersonnelConfig} />
}
