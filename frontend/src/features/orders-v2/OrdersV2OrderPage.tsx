import { useAuth } from '../auth/AuthProvider'
import { CoordinatorOrderFlowPage } from './coordinator-flow/CoordinatorOrderFlowPage'
import { OrdersV2DetailsPage } from './OrdersV2DetailsPage'

export function OrdersV2OrderPage() {
  const { session } = useAuth()

  if (session?.ordersRole === 'Koordynator') {
    return <CoordinatorOrderFlowPage />
  }

  return <OrdersV2DetailsPage />
}
