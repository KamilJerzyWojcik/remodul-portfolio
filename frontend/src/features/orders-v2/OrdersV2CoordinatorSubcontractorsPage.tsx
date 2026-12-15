import { OrdersV2PersonnelDirectory } from './personnel/OrdersV2PersonnelDirectory'
import { ordersV2SubcontractorsPersonnelConfig } from './personnel/ordersV2PersonnelDirectoryConfigs'

export function OrdersV2CoordinatorSubcontractorsPage() {
  return <OrdersV2PersonnelDirectory config={ordersV2SubcontractorsPersonnelConfig} />
}
