import type { ReactNode } from 'react'
import { OrdersV2StageStepper } from '../../OrdersV2StageStepper'
import type {
  OrdersV2FormStage,
  OrdersV2PlanningCompletenessStatus,
} from '../../ordersV2Api'
import { DetailsBaseInfo } from './DetailsBaseInfo'
import { DetailsHeaderStatus } from './DetailsHeaderStatus'

export function DetailsPageHeader({
  status,
  statusLabel,
  nextActionLabel,
  currentStage,
  stepperLabels,
  baseInfoRows,
}: {
  status: OrdersV2PlanningCompletenessStatus
  statusLabel: string
  nextActionLabel: string
  currentStage: OrdersV2FormStage
  stepperLabels: Record<OrdersV2FormStage, string>
  baseInfoRows: Array<{ label: string; value: ReactNode; testId: string }>
}) {
  return (
    <>
      <DetailsHeaderStatus
        status={status}
        statusLabel={statusLabel}
        nextActionLabel={nextActionLabel}
      />
      <OrdersV2StageStepper currentStage={currentStage} labels={stepperLabels} />
      <DetailsBaseInfo rows={baseInfoRows} />
    </>
  )
}
