import { OrdersV2PersonnelDirectory } from './personnel/OrdersV2PersonnelDirectory'
import { ordersV2WarehousemenPersonnelConfig } from './personnel/ordersV2PersonnelDirectoryConfigs'

export function OrdersV2WarehousemenPage() {
  return <OrdersV2PersonnelDirectory config={ordersV2WarehousemenPersonnelConfig} />
}
