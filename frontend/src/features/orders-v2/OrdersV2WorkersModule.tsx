import { OrdersV2PersonnelDirectory } from './personnel/OrdersV2PersonnelDirectory'
import {
  ordersV2CoordinatorWorkersPersonnelConfig,
  ordersV2SubcontractorWorkersPersonnelConfig,
} from './personnel/ordersV2PersonnelDirectoryConfigs'

type OrdersV2WorkersModuleMode = 'coordinator' | 'subcontractor'

export function OrdersV2WorkersModule({ mode }: { mode: OrdersV2WorkersModuleMode }) {
  return (
    <OrdersV2PersonnelDirectory
      config={mode === 'coordinator'
        ? ordersV2CoordinatorWorkersPersonnelConfig
        : ordersV2SubcontractorWorkersPersonnelConfig}
    />
  )
}
