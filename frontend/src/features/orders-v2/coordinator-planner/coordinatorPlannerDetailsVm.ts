import { coordinatorOperationalStatusKey } from '../coordinator-flow/coordinatorFlowDisplay'
import { buildCoordinatorFlowViewModel } from '../coordinator-flow/coordinatorFlowModel'
import {
  coordinatorStepDescriptionKey,
  coordinatorStepTitleKey,
} from '../coordinator-flow/coordinatorFlowText'
import type { OrdersV2CoordinatorTimeline } from '../ordersV2Api'

export type CoordinatorPlannerActionVm = {
  activeStepId: OrdersV2CoordinatorTimeline['activeStepId']
  titleKey: string
  descriptionKey: string
  statusKey: string
  blockerKeys: string[]
  openHref: string
}

export function buildDetailsVm(timeline: OrdersV2CoordinatorTimeline | null) {
  const action = timeline ? buildCoordinatorPlannerActionVm(timeline) : null
  return {
    action,
  }
}

function buildCoordinatorPlannerActionVm(timeline: OrdersV2CoordinatorTimeline): CoordinatorPlannerActionVm {
  const flowVm = buildCoordinatorFlowViewModel(timeline)
  const activeStep = flowVm.steps.find((step) => step.stepId === flowVm.activeStepId)

  return {
    activeStepId: flowVm.activeStepId,
    titleKey: coordinatorStepTitleKey(flowVm.activeStepId),
    descriptionKey: coordinatorStepDescriptionKey(flowVm.activeStepId),
    statusKey: coordinatorOperationalStatusKey(timeline, flowVm.activeStepId),
    blockerKeys: activeStep?.blockers ?? [],
    openHref: `/orders-v2/orders/${timeline.orderId}`,
  }
}

export type CoordinatorPlannerDetailsVm = ReturnType<typeof buildDetailsVm>
