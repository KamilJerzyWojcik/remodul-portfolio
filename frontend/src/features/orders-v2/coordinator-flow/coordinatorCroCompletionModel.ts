import type { OrdersV2CoordinatorForemanDuringSnapshot } from '../ordersV2Api'

const COMPLETE_COORDINATOR_CRO_BLOCKER = 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro'
const WAITING_CRO_MEASUREMENT_BLOCKER = 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForCroMeasurement'

export function isCoordinatorCroActionRequired(during: OrdersV2CoordinatorForemanDuringSnapshot): boolean {
  return during.croStatus === 'deferred_to_coordinator'
}

export function isCroActionBlockerKey(blockerKey: string | null | undefined): boolean {
  return blockerKey === COMPLETE_COORDINATOR_CRO_BLOCKER
    || blockerKey === WAITING_CRO_MEASUREMENT_BLOCKER
}
