import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { CoordinatorStepper } from './CoordinatorStepper'
import { COORDINATOR_FLOW_STEP_IDS } from './coordinatorFlowModel'
import type { OrdersV2CoordinatorFlowStepId, OrdersV2CoordinatorTimeline } from '../ordersV2Api'

function t(key: string) {
  return key
}

function makeTimeline(activeStepId: OrdersV2CoordinatorFlowStepId): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/0001',
    businessStatus: 'Gotowe72h',
    formStage: 'ZbieranieInformacji',
    activeStepId,
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
      stepId,
      status: stepId === activeStepId ? 'active' : 'pending',
      blockers: [],
    })),
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
      activityDescription: '',
      keysLocation: '',
      oldTechnologyPdf: '',
      newTechnologyPdf: '',
      workGuidelines: '',
      copperInstallationScope: '',
      aggregatesLocation: '',
      crewWorkLimitations: '',
      itemsToTake: '',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      warehouseRequestedObjects: [],
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
      dataComplete: true,
      estimatedAmount: '2000',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: 'worker-1',
      foreman: 'Foreman',
      workerIds: ['worker-1'],
      workers: 'Foreman',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: null,
      executionDoneAt: null,
      foremanWorkflowStatus: 'GOTOWA_DO_STARTU',
      workDocumentationReadyForSealing: false,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: null,
    },
    invoiceSnapshot: {
      invoiceIssued: false,
      modernizationProtocolApproved: false,
      canIssueInvoice: false,
      paymentCompleted: false,
    },
  }
}

describe('CoordinatorStepper', () => {
  test('renders active step with accent eyebrow and pending rows compact', () => {
    render(<CoordinatorStepper timeline={makeTimeline('estimate')} activeStepId="estimate" t={t} />)

    const stepper = screen.getByTestId('coordinator-flow-stepper')
    const activeRow = within(stepper).getByTestId('coordinator-flow-stepper-estimate')
    expect(activeRow).toHaveAttribute('data-state', 'active')
    expect(activeRow).toHaveTextContent('ordersV2.coordinatorFlow.stepStatus.active')
    expect(activeRow).toHaveTextContent('ordersV2.coordinatorFlow.steps.estimate.title')
  })

  test('done steps render with summary copy and check icon while toggle defaults to hide', () => {
    const timeline = makeTimeline('crewAssignment')
    timeline.steps = timeline.steps.map((step) => {
      const idx = COORDINATOR_FLOW_STEP_IDS.indexOf(step.stepId)
      const activeIdx = COORDINATOR_FLOW_STEP_IDS.indexOf('crewAssignment')
      const status: typeof step.status = idx < activeIdx ? 'complete' : idx === activeIdx ? 'active' : 'pending'
      return { ...step, status }
    })

    render(<CoordinatorStepper timeline={timeline} activeStepId="crewAssignment" t={t} />)

    const stepper = screen.getByTestId('coordinator-flow-stepper')
    // 4 done steps exist (waiting/exception/warehouse/estimate); since defaultHide is on for >=3, none rendered.
    expect(within(stepper).queryByTestId('coordinator-flow-stepper-waitingForSpecialistData')).not.toBeInTheDocument()
    expect(within(stepper).queryByTestId('coordinator-flow-stepper-estimate')).not.toBeInTheDocument()
    // Toggle visible with count
    const toggle = screen.getByTestId('coordinator-flow-stepper-toggle-done')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('ordersV2.coordinatorFlow.stepper.doneCountPrefix: 4')

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const doneRow = screen.getByTestId('coordinator-flow-stepper-estimate')
    expect(doneRow).toHaveAttribute('data-state', 'complete')
    expect(doneRow).toHaveTextContent('ordersV2.coordinatorFlow.stepper.summary.estimate')
  })

  test('hides toggle when nothing is done yet', () => {
    render(<CoordinatorStepper timeline={makeTimeline('waitingForSpecialistData')} activeStepId="waitingForSpecialistData" t={t} />)

    expect(screen.queryByTestId('coordinator-flow-stepper-toggle-done')).not.toBeInTheDocument()
  })

  test('motion-reduce class is present on transition wrappers for prefers-reduced-motion users', () => {
    render(<CoordinatorStepper timeline={makeTimeline('estimate')} activeStepId="estimate" t={t} />)

    const activeRow = screen.getByTestId('coordinator-flow-stepper-estimate')
    expect(activeRow.className).toContain('motion-reduce:transition-none')
  })
})
