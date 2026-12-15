import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import {
  isCriticalStatus,
  nextStepKey,
  planningStatus,
  priorityWeight,
  resolveActionLabelKey,
  resolveStatusLabelKey,
  statusBadgeClass,
  statusCardClass,
  statusLabelKey,
  statusPreviewClass,
} from './planningCalendarStatus'

function makeEntry(overrides?: Partial<OrdersV2PlanningCalendarItem>): OrdersV2PlanningCalendarItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-01',
    locationLabel: 'Warszawa',
    specialistLabel: 'Specjalista 1',
    partnerLabel: 'Partner 1',
    businessStatus: 'DoUzupelnienia',
    calendarCompletenessStatus: 'MissingDetails',
    estimateProvided: false,
    subcontractorAssigned: false,
    crewReady: false,
    ...overrides,
  }
}

test('maps missing estimate label by role', () => {
  expect(statusLabelKey('MissingEstimate', 'Koordynator')).toBe('ordersV2.planning.status.missingEstimate')
  expect(statusLabelKey('MissingEstimate', 'Specjalista')).toBe('ordersV2.planning.status.awaitingEstimate')
  expect(statusLabelKey('AwaitingWorkDocumentationSeal', 'Koordynator')).toBe('ordersV2.planning.status.awaitingWorkDocumentationSeal')
  expect(statusLabelKey('AwaitingModernizationProtocol', 'Koordynator')).toBe('ordersV2.planning.status.awaitingModernizationProtocol')
})

test('maps complete + Gotowe72h to ready-to-start-execution', () => {
  expect(
    planningStatus(
      makeEntry({
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'Complete',
      }),
    ),
  ).toBe('ReadyToStartExecution')
})

test('keeps priority order from critical statuses to invoiced', () => {
  expect(priorityWeight('MissingDetails')).toBeLessThan(priorityWeight('MissingEstimate'))
  expect(priorityWeight('MissingEstimate')).toBeLessThan(priorityWeight('ReadyToStartExecution'))
  expect(priorityWeight('ReadyToStartExecution')).toBeLessThan(priorityWeight('AwaitingWorkDocumentationSeal'))
  expect(priorityWeight('AwaitingWorkDocumentationSeal')).toBeLessThan(priorityWeight('AwaitingModernizationProtocol'))
  expect(priorityWeight('AwaitingModernizationProtocol')).toBeLessThan(priorityWeight('Invoiced'))
})

test('resolves next steps and criticality for planning statuses', () => {
  expect(nextStepKey('MissingEstimate', 'Koordynator')).toBe('ordersV2.planning.nextStep.addEstimate')
  expect(nextStepKey('MissingEstimate', 'Specjalista')).toBe('ordersV2.planning.nextStep.dataComplete')
  expect(nextStepKey('AwaitingWorkDocumentationSeal', 'Koordynator')).toBe('ordersV2.planning.nextStep.sealWorkDocumentation')
  expect(nextStepKey('AwaitingModernizationProtocol', 'Koordynator')).toBe('ordersV2.planning.nextStep.awaitModernizationProtocol')
  expect(isCriticalStatus('AwaitingWorkDocumentationSeal')).toBe(true)
  expect(isCriticalStatus('AwaitingModernizationProtocol')).toBe(true)
  expect(isCriticalStatus('Invoiced')).toBe(false)
})

test('resolves fallback keys for role-aware labels and actions', () => {
  expect(
    resolveStatusLabelKey('ordersV2.planning.status.missingEstimate', 'MissingEstimate', 'Specjalista'),
  ).toBe('ordersV2.planning.status.awaitingEstimate')
  expect(
    resolveActionLabelKey('ordersV2.planning.nextStep.addEstimate', 'MissingEstimate', 'Specjalista'),
  ).toBe('ordersV2.planning.nextStep.dataComplete')
})

test('returns semantic planning status classes instead of raw Tailwind palette utilities', () => {
  expect(statusBadgeClass('MissingDetails')).toContain('status-badge')
  expect(statusBadgeClass('MissingDetails')).toContain('status-badge--missing-details')
  expect(statusBadgeClass('AwaitingWorkDocumentationSeal')).toContain('status-badge--awaiting-work-documentation-seal')
  expect(statusBadgeClass('AwaitingModernizationProtocol')).toContain('status-badge--awaiting-modernization-protocol')
  expect(statusCardClass('ReadyToStartExecution')).toContain('status-card--ready')
  expect(statusPreviewClass('Invoiced')).toContain('status-preview--invoiced')
})
