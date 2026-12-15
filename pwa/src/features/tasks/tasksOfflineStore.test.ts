import { describe, expect, test, vi } from 'vitest'
import type { ForemanTaskDetail, ForemanTaskListItem } from './taskTypes'
import { createIndexedDbTasksOfflineStore, createMemoryTasksOfflineStore } from './tasksOfflineStore'

function createTask(orderId: string): ForemanTaskListItem {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    orderType: 'Demontaz',
    executionDate: '2026-04-10',
    location: `Miasto ${orderId}`,
  }
}

function createDetail(orderId: string): ForemanTaskDetail {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    orderType: 'Demontaz',
    executionDate: '2026-04-10',
    location: `Miasto ${orderId}`,
    partnerName: `Partner ${orderId}`,
    partnerPhone: '+48 700 123 456',
  }
}

describe('tasksOfflineStore', () => {
  test('keeps task snapshots separated per signed-in worker', async () => {
    const store = createMemoryTasksOfflineStore()

    await store.writeSnapshot('worker-1', {
      tasks: [createTask('order-1')],
      details: { 'order-1': createDetail('order-1') },
      lastSuccessfulSyncAt: '2026-04-10T10:15:00.000Z',
      outbox: [],
    })

    await store.writeSnapshot('worker-2', {
      tasks: [createTask('order-2')],
      details: { 'order-2': createDetail('order-2') },
      lastSuccessfulSyncAt: '2026-04-10T10:20:00.000Z',
      outbox: [],
    })

    const workerOne = await store.readSnapshot('worker-1')
    const workerTwo = await store.readSnapshot('worker-2')

    expect(workerOne?.tasks.map((task) => task.orderId)).toEqual(['order-1'])
    expect(Object.keys(workerOne?.details ?? {})).toEqual(['order-1'])
    expect(workerTwo?.tasks.map((task) => task.orderId)).toEqual(['order-2'])
    expect(Object.keys(workerTwo?.details ?? {})).toEqual(['order-2'])
  })

  test('replaces the current task set and removes details for tasks that disappeared from the live list', async () => {
    const store = createMemoryTasksOfflineStore()

    await store.writeSnapshot('worker-1', {
      tasks: [createTask('order-1'), createTask('order-2')],
      details: {
        'order-1': createDetail('order-1'),
        'order-2': createDetail('order-2'),
      },
      lastSuccessfulSyncAt: '2026-04-10T10:15:00.000Z',
      outbox: [],
    })

    await store.writeSnapshot('worker-1', {
      tasks: [createTask('order-2')],
      details: {
        'order-2': createDetail('order-2'),
      },
      lastSuccessfulSyncAt: '2026-04-10T10:30:00.000Z',
      outbox: [],
    })

    const snapshot = await store.readSnapshot('worker-1')

    expect(snapshot?.tasks.map((task) => task.orderId)).toEqual(['order-2'])
    expect(Object.keys(snapshot?.details ?? {})).toEqual(['order-2'])
  })

  test('falls back to in-memory storage when IndexedDB cannot be opened', async () => {
    const store = createIndexedDbTasksOfflineStore({
      openDatabase: vi.fn(async () => {
        throw new Error('IndexedDB blocked')
      }),
    })

    await store.writeSnapshot('worker-1', {
      tasks: [createTask('order-1')],
      details: { 'order-1': createDetail('order-1') },
      lastSuccessfulSyncAt: '2026-04-10T10:15:00.000Z',
      outbox: [],
    })

    const snapshot = await store.readSnapshot('worker-1')

    expect(snapshot?.tasks.map((task) => task.orderId)).toEqual(['order-1'])
    expect(await store.canPersistOffline()).toBe(false)
  })
})
