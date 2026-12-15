import { describe, expect, test } from 'vitest'
import {
  keepDetailsForTaskBuckets,
  normalizePartnerTaskBuckets,
  normalizePartnerTasksSnapshot,
} from './partnerTasksRuntimeModel'
import type { PartnerTaskDetails, PartnerTaskListItem } from './partnerTaskTypes'

function createTask(orderId: string, overrides: Partial<PartnerTaskListItem> = {}): PartnerTaskListItem {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    address: `Adres ${orderId}`,
    listStatus: 'active',
    completedAt: null,
    ...overrides,
  }
}

function createDetails(orderId: string): PartnerTaskDetails {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    executionDate: null,
    location: null,
    businessStatus: 'WRealizacji',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanContact: null,
    beforePartnerConfirmation: {
      status: 'not_sent',
      sentAt: null,
      confirmedAt: null,
      approvedByRole: null,
      note: null,
    },
    afterPartnerConfirmation: {
      status: 'not_sent',
      sentAt: null,
      confirmedAt: null,
      approvedByRole: null,
      note: null,
    },
    workDocumentation: null,
    beforePhotos: [],
    afterPhotos: [],
    beforeAttempts: [],
    afterAttempts: [],
    availableActions: [],
  }
}

describe('partnerTasksRuntimeModel', () => {
  test('normalizes grouped list buckets and clones bucket arrays', () => {
    const active = [createTask('order-1')]
    const completed = [
      createTask('order-2', {
        listStatus: 'completed',
        completedAt: '2026-04-10T12:32:00.000Z',
      }),
    ]

    const buckets = normalizePartnerTaskBuckets({ active, completed })

    expect(buckets).toEqual({ active, completed })
    expect(buckets.active).not.toBe(active)
    expect(buckets.completed).not.toBe(completed)
  })

  test('migrates old snapshots with tasks array into active bucket', () => {
    const snapshot = normalizePartnerTasksSnapshot({
      tasks: [createTask('order-legacy')],
      detailsByOrderId: {},
      lastSuccessfulSyncAt: '2026-04-10T12:00:00.000Z',
      lastSeenRealtimeEventId: null,
    })

    expect(snapshot.taskBuckets.active.map((task) => task.orderId)).toEqual(['order-legacy'])
    expect(snapshot.taskBuckets.completed).toEqual([])
    expect(snapshot.lastSuccessfulSyncAt).toBe('2026-04-10T12:00:00.000Z')
  })

  test('keeps cached details only for ids visible in active or completed buckets', () => {
    const details = keepDetailsForTaskBuckets(
      {
        'order-1': createDetails('order-1'),
        'order-2': createDetails('order-2'),
        'order-old': createDetails('order-old'),
      },
      {
        active: [createTask('order-1')],
        completed: [createTask('order-2', { listStatus: 'completed' })],
      },
    )

    expect(Object.keys(details).sort()).toEqual(['order-1', 'order-2'])
  })
})
