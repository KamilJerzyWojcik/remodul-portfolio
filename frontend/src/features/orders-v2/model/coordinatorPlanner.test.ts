import { buildCoordinatorPlannerVm, type OrdersV2CoordinatorPlannerItem } from './coordinatorPlanner'

function makeItem(overrides?: Partial<OrdersV2CoordinatorPlannerItem>): OrdersV2CoordinatorPlannerItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-09',
    locationLabel: 'Warszawa',
    timeWindowLabel: null,
    plannerBadge: 'MissingDetails',
    plannerHint: 'ordersV2.coordinatorPlanner.hint.missingDetails',
    isToday: true,
    laneKind: 'unassigned',
    laneId: 'lane-unassigned',
    lanePrimaryLabel: 'Nieprzypisane',
    laneSecondaryLabel: 'Przeciagnij do ekipy',
    foremanLabel: null,
    subcontractorLabel: null,
    subcontractorAssigned: false,
    crewStatus: null,
    ...overrides,
  }
}

describe('buildCoordinatorPlannerVm', () => {
  test('splits unassigned work from dynamic foreman rows and highlights today', () => {
    const vm = buildCoordinatorPlannerVm(
      [
        makeItem(),
        makeItem({
          orderId: 'order-2',
          orderNumber: 'ZLV2-2',
          laneKind: 'foreman',
          laneId: 'lane-foreman-1',
          lanePrimaryLabel: 'Jan Brygadzista',
          laneSecondaryLabel: 'Wlasna ekipa',
          foremanLabel: 'Jan Brygadzista',
        }),
      ],
      { from: '2026-03-09', days: 14, activeFilter: 'all', todayIso: '2026-03-09' },
    )

    expect(vm.foremanRows).toHaveLength(1)
    expect(vm.foremanRows[0].lanePrimaryLabel).toBe('Jan Brygadzista')
    expect(vm.foremanRows[0].assignedDayCount).toBe(1)
    expect(vm.days[0].isToday).toBe(true)
    expect(vm.days[0].loadCount).toBe(2)
    expect(vm.days[0].assignedCount).toBe(1)
    expect(vm.days[0].unassignedCount).toBe(1)
    expect(vm.unassignedByDay['2026-03-09']).toHaveLength(1)
    expect(vm.foremanRows[0].slotByDay['2026-03-09'][0]?.orderId).toBe('order-2')
  })

  test('filters invoices and counts summary tiles from full dataset', () => {
    const vm = buildCoordinatorPlannerVm(
      [
        makeItem({ plannerBadge: 'MissingDetails' }),
        makeItem({ orderId: 'order-2', orderNumber: 'ZLV2-2', plannerBadge: 'MissingEstimate', isToday: false, executionDate: '2026-03-10' }),
        makeItem({ orderId: 'order-3', orderNumber: 'ZLV2-3', plannerBadge: 'Invoices', isToday: false, executionDate: '2026-03-11' }),
      ],
      { from: '2026-03-09', days: 14, activeFilter: 'invoices', todayIso: '2026-03-09' },
    )

    expect(vm.summary.today).toBe(1)
    expect(vm.summary.missingDetails).toBe(1)
    expect(vm.summary.missingEstimate).toBe(1)
    expect(vm.summary.invoices).toBe(1)
    expect(vm.days[2].loadCount).toBe(1)
    expect(vm.days[2].assignedCount).toBe(0)
    expect(vm.days[2].unassignedCount).toBe(1)
    expect(Object.values(vm.unassignedByDay).flat()).toHaveLength(1)
    expect(vm.foremanRows).toHaveLength(0)
    expect(vm.unassignedByDay['2026-03-11'][0].orderNumber).toBe('ZLV2-3')
  })

  test('keeps all foreman orders scheduled for the same day in one lane', () => {
    const vm = buildCoordinatorPlannerVm(
      [
        makeItem({
          orderId: 'order-2',
          orderNumber: 'ZLV2-2',
          laneKind: 'foreman',
          laneId: 'lane-foreman-1',
          lanePrimaryLabel: 'Jan Brygadzista',
          laneSecondaryLabel: 'Wlasna ekipa',
          foremanLabel: 'Jan Brygadzista',
        }),
        makeItem({
          orderId: 'order-3',
          orderNumber: 'ZLV2-3',
          plannerBadge: 'MissingEstimate',
          laneKind: 'foreman',
          laneId: 'lane-foreman-1',
          lanePrimaryLabel: 'Jan Brygadzista',
          laneSecondaryLabel: 'Wlasna ekipa',
          foremanLabel: 'Jan Brygadzista',
        }),
      ],
      { from: '2026-03-09', days: 14, activeFilter: 'all', todayIso: '2026-03-09' },
    )

    expect(vm.foremanRows).toHaveLength(1)
    expect(vm.foremanRows[0].assignedDayCount).toBe(2)
    expect(vm.foremanRows[0].slotByDay['2026-03-09']).toHaveLength(2)
    expect(vm.foremanRows[0].slotByDay['2026-03-09'].map((item) => item.orderId)).toEqual(['order-2', 'order-3'])
  })
})
