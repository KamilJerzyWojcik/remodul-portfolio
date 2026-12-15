import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type {
  OrdersV2CoordinatorPlannerItem,
  OrdersV2CoordinatorTimeline,
  OrdersV2Worker,
} from '../ordersV2Api'
import {
  buildCoordinatorDispatchBoardVm,
  buildCoordinatorDispatchOrderAction,
  DISPATCH_BOARD_DAYS,
} from './dispatchBoardVm'

function makeWorker(index: number): OrdersV2Worker {
  return {
    workerId: `worker-${index}`,
    subcontractorId: null,
    firstName: `Brygadzista`,
    lastName: `${index}`,
    phone: `50000000${index}`,
    email: `foreman-${index}@example.com`,
    isActive: true,
  }
}

function makeItem(overrides: Partial<OrdersV2CoordinatorPlannerItem>): OrdersV2CoordinatorPlannerItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-05-13',
    locationLabel: 'Warszawa, Prosta 1',
    timeWindowLabel: null,
    plannerBadge: 'Complete',
    plannerHint: '',
    isToday: false,
    laneKind: 'foreman',
    laneId: 'worker-1',
    lanePrimaryLabel: 'Brygadzista 1',
    laneSecondaryLabel: 'Wlasna ekipa',
    foremanLabel: 'Brygadzista 1',
    subcontractorLabel: null,
    subcontractorAssigned: false,
    crewStatus: 'Completed',
    ...overrides,
  }
}

function makeLargeBoardItems(): OrdersV2CoordinatorPlannerItem[] {
  const items: OrdersV2CoordinatorPlannerItem[] = []
  for (let index = 0; index < 150; index += 1) {
    const day = 13 + (index % DISPATCH_BOARD_DAYS)
    const workerIndex = (index % 10) + 1
    items.push(makeItem({
      orderId: `order-${index}`,
      orderNumber: `ZLV2-${String(index).padStart(3, '0')}`,
      executionDate: `2026-05-${String(day).padStart(2, '0')}`,
      laneId: `worker-${workerIndex}`,
      lanePrimaryLabel: `Brygadzista ${workerIndex}`,
      foremanLabel: `Brygadzista ${workerIndex}`,
      locationLabel: `Miasto ${index}`,
    }))
  }

  return [
    ...items,
    ...Array.from({ length: 8 }, (_, index) => makeItem({
      orderId: `overflow-${index}`,
      orderNumber: `OV-${index}`,
      executionDate: '2026-05-13',
      laneId: 'worker-1',
      lanePrimaryLabel: 'Brygadzista 1',
      foremanLabel: 'Brygadzista 1',
    })),
    makeItem({
      orderId: 'unassigned-1',
      orderNumber: 'UN-1',
      plannerBadge: 'ReadyToStartExecution',
      laneKind: 'unassigned',
      laneId: 'unassigned',
      lanePrimaryLabel: 'Nieobsadzone',
      laneSecondaryLabel: '',
      foremanLabel: null,
      crewStatus: null,
    }),
    makeItem({
      orderId: 'missing-1',
      orderNumber: 'MISS-1',
      plannerBadge: 'MissingDetails',
      executionDate: '2026-05-14',
    }),
  ]
}

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-work-documentation',
    orderNumber: 'ZLV2-P',
    businessStatus: 'WRealizacji',
    formStage: 'WRealizacji',
    activeStepId: 'workDocumentationReview',
    steps: [
      { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
      { stepId: 'workDocumentationReview', status: 'active', blockers: ['FOREMAN_K3_REVIEW_REQUIRED'] },
    ],
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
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
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'ReadyForExecution',
      dataComplete: true,
      estimatedAmount: '1200',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: 'worker-1',
      foreman: 'Brygadzista 1',
      workerIds: ['worker-1'],
      workers: 'Brygadzista 1',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: '2026-05-13T08:00:00Z',
      executionDoneAt: null,
      foremanWorkflowStatus: 'W_REALIZACJI',
      workDocumentationReadyForSealing: false,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: null,
      foremanWorkflow: null,
    },
    invoiceSnapshot: {
      invoiceIssued: false,
      modernizationProtocolApproved: false,
      canIssueInvoice: false,
      paymentCompleted: false,
    },
    ...overrides,
  }
}

describe('dispatch board view model', () => {
  test('builds a compact 14-day board for 10 foremen and 150+ orders', () => {
    const vm = buildCoordinatorDispatchBoardVm({
      todayIso: '2026-05-13',
      anchorIso: '2026-05-13',
      workers: Array.from({ length: 10 }, (_, index) => makeWorker(index + 1)),
      items: makeLargeBoardItems(),
    })

    expect(vm.days).toHaveLength(14)
    expect(vm.lanes).toHaveLength(11)
    expect(vm.lanes[0]).toMatchObject({ laneId: 'unassigned', kind: 'unassigned' })
    expect(vm.alerts.map((alert) => alert.id)).toEqual(['unassigned', 'missingData'])
    expect(vm.hiddenZeroAlertIds).toContain('invoices')
    expect(vm.cells['worker-1|2026-05-13'].visibleItems).toHaveLength(3)
    expect(vm.cells['worker-1|2026-05-13'].overflowCount).toBeGreaterThan(0)
    expect(vm.days[0]).toMatchObject({
      iso: '2026-05-13',
      ordersCount: expect.any(Number),
      blockersCount: expect.any(Number),
    })
  })

  test('shows one neutral reaction when there are no actionable alerts', () => {
    const vm = buildCoordinatorDispatchBoardVm({
      todayIso: '2026-05-13',
      anchorIso: '2026-05-13',
      workers: [makeWorker(1)],
      items: [makeItem({ orderId: 'complete-1', plannerBadge: 'Complete' })],
    })

    expect(vm.alerts).toEqual([])
    expect(vm.neutralReactionKey).toBe('ordersV2.coordinatorDispatchBoard.reactions.neutral')
  })

  test('filters visible board data by active invoice reaction without changing full-range reaction counts', () => {
    const vm = buildCoordinatorDispatchBoardVm({
      todayIso: '2026-05-13',
      anchorIso: '2026-05-13',
      workers: [makeWorker(1), makeWorker(2)],
      activeReactionFilter: 'invoices',
      items: [
        makeItem({ orderId: 'invoice-1', orderNumber: 'INV-1', plannerBadge: 'Invoices' }),
        makeItem({ orderId: 'work-documentation-1', orderNumber: 'PRO-1', plannerBadge: 'WorkDocumentations' }),
        makeItem({
          orderId: 'missing-1',
          orderNumber: 'MIS-1',
          executionDate: '2026-05-14',
          plannerBadge: 'MissingDetails',
        }),
      ],
    })

    expect(vm.alerts.find((alert) => alert.id === 'invoices')).toMatchObject({ count: 1 })
    expect(vm.alerts.find((alert) => alert.id === 'workDocumentations')).toMatchObject({ count: 1 })
    expect(vm.alerts.find((alert) => alert.id === 'missingData')).toMatchObject({ count: 1 })
    expect(vm.lanes.map((lane) => lane.laneId)).toEqual(['worker-1'])
    expect(vm.cells['worker-1|2026-05-13'].items.map((item) => item.orderId)).toEqual(['invoice-1'])
    expect(vm.days[0]).toMatchObject({ ordersCount: 1, blockersCount: 1 })
    expect(vm.days[1]).toMatchObject({ ordersCount: 0, blockersCount: 0 })
  })

  test('counts completed orders separately from invoice blockers', () => {
    const vm = buildCoordinatorDispatchBoardVm({
      todayIso: '2026-05-13',
      anchorIso: '2026-05-13',
      workers: [makeWorker(1)],
      activeReactionFilter: 'completed',
      items: [
        makeItem({ orderId: 'completed-1', orderNumber: 'DONE-1', plannerBadge: 'Completed' }),
        makeItem({ orderId: 'invoice-1', orderNumber: 'INV-1', plannerBadge: 'Invoices' }),
      ],
    })

    expect(vm.alerts.find((alert) => alert.id === 'completed')).toMatchObject({ count: 1, tone: 'success' })
    expect(vm.alerts.find((alert) => alert.id === 'invoices')).toMatchObject({ count: 1 })
    expect(vm.lanes.map((lane) => lane.laneId)).toEqual(['worker-1'])
    expect(vm.cells['worker-1|2026-05-13'].items.map((item) => item.orderId)).toEqual(['completed-1'])
    expect(vm.days[0]).toMatchObject({ ordersCount: 1, blockersCount: 0 })
  })

  test('keeps an active zero-count reaction visible so it can be cleared', () => {
    const vm = buildCoordinatorDispatchBoardVm({
      todayIso: '2026-05-13',
      anchorIso: '2026-05-13',
      workers: [makeWorker(1)],
      activeReactionFilter: 'invoices',
      items: [makeItem({ orderId: 'complete-1', plannerBadge: 'Complete' })],
    })

    expect(vm.alerts.find((alert) => alert.id === 'invoices')).toMatchObject({ count: 0 })
    expect(vm.hiddenZeroAlertIds).not.toContain('invoices')
  })

  test('builds primary CTA to the active coordinator section', () => {
    const action = buildCoordinatorDispatchOrderAction(makeTimeline())

    expect(action.activeStepId).toBe('workDocumentationReview')
    expect(action.primaryHref).toBe('/orders-v2/orders/order-work-documentation?returnTo=coordinator-calendar#coordinator-work-documentation')
    expect(action).not.toHaveProperty('fullOrderHref')
    expect(action.blockerKeys).toEqual([
      'ordersV2.coordinatorDispatchBoard.blockers.FOREMAN_K3_REVIEW_REQUIRED',
    ])
  })

  test('maps generic workDocumentation blocker to waiting-for-foreman state in the drawer', () => {
    const action = buildCoordinatorDispatchOrderAction(makeTimeline({
      steps: [
        { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
        { stepId: 'workDocumentationReview', status: 'active', blockers: ['WORK_DOCUMENTATION_REVIEW_REQUIRED'] },
      ],
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'not_started',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          during: {
            status: 'blocked',
            objectsCount: 0,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: null,
          },
          after: {
            status: 'blocked',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          blockers: ['FOREMAN_BEFORE_REQUIRED'],
        },
      },
    }))

    expect(action.blockerKeys).toEqual([
      'ordersV2.coordinatorDispatchBoard.blockers.FOREMAN_BEFORE_REQUIRED',
    ])
  })

  test('maps generic workDocumentation blocker to coordinator foreman-review state in the drawer', () => {
    const action = buildCoordinatorDispatchOrderAction(makeTimeline({
      steps: [
        { stepId: 'waitingForSpecialistData', status: 'complete', blockers: [] },
        { stepId: 'workDocumentationReview', status: 'active', blockers: ['WORK_DOCUMENTATION_REVIEW_REQUIRED'] },
      ],
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'pending_review',
            photosCount: 2,
            submittedAt: '2026-05-13T08:10:00Z',
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          during: {
            status: 'blocked',
            objectsCount: 0,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: null,
          },
          after: {
            status: 'blocked',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          blockers: ['FOREMAN_BEFORE_DECISION_REQUIRED'],
        },
      },
    }))

    expect(action.blockerKeys).toEqual([
      'ordersV2.coordinatorDispatchBoard.blockers.FOREMAN_BEFORE_DECISION_REQUIRED',
    ])
  })
})

describe('coordinator dispatch board legacy guard', () => {
  test('new module does not import the legacy coordinator planner module', () => {
    const moduleRoot = join(process.cwd(), 'src', 'features', 'orders-v2', 'coordinator-dispatch-board')
    const entryFile = join(moduleRoot, '..', 'OrdersV2CoordinatorDispatchBoardPage.tsx')
    const files = [entryFile, ...collectFiles(moduleRoot)]

    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      expect(source, file).not.toContain('coordinator-planner')
      expect(source, file).not.toContain('OrdersV2CoordinatorPlannerPage')
      expect(source, file).not.toContain('useCoordinatorPlannerPage')
      expect(source, file).not.toContain('model/coordinatorPlanner')
    }
  })
})

function collectFiles(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const fullPath = join(root, name)
    const stats = statSync(fullPath)
    if (stats.isDirectory()) return collectFiles(fullPath)
    return /\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts') && !name.endsWith('.test.tsx')
      ? [fullPath]
      : []
  })
}
