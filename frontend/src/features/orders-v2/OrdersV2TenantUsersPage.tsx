import { OrdersV2PersonnelDirectory } from './personnel/OrdersV2PersonnelDirectory'
import {
  ordersV2CoordinatorsPersonnelConfig,
  ordersV2SpecialistsPersonnelConfig,
} from './personnel/ordersV2PersonnelDirectoryConfigs'

type TenantUsersMode = 'specialists' | 'coordinators'

export function OrdersV2TenantUsersPage({ mode }: { mode: TenantUsersMode }) {
  return (
    <OrdersV2PersonnelDirectory
      config={mode === 'specialists' ? ordersV2SpecialistsPersonnelConfig : ordersV2CoordinatorsPersonnelConfig}
    />
  )
}
