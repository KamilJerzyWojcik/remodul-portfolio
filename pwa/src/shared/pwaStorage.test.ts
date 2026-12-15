import { describe, expect, test, vi } from 'vitest'
import {
  createIndexedDbAppStateStore,
} from './pwaStorage'

type AppStateRecord = {
  key: string
  value: unknown
}

function createFakeIndexedDbHarness() {
  const records = new Map<string, unknown>()

  const database = {
    close: vi.fn(),
    transaction: vi.fn(() => {
      const transaction = {
        oncomplete: null as ((event: Event) => void) | null,
        onerror: null as ((event: Event) => void) | null,
        error: null as Error | null,
        objectStore: () => ({
          get: (key: string) => {
            const request = {
              onsuccess: null as ((event: Event) => void) | null,
              onerror: null as ((event: Event) => void) | null,
              error: null as Error | null,
              result: undefined as unknown,
            }

            queueMicrotask(() => {
              request.result = records.has(key)
                ? { key, value: structuredClone(records.get(key)) }
                : undefined
              request.onsuccess?.(new Event('success'))
              transaction.oncomplete?.(new Event('complete'))
            })

            return request as unknown as IDBRequest
          },
          put: (record: AppStateRecord) => {
            queueMicrotask(() => {
              records.set(record.key, structuredClone(record.value))
              transaction.oncomplete?.(new Event('complete'))
            })
          },
          delete: (key: string) => {
            queueMicrotask(() => {
              records.delete(key)
              transaction.oncomplete?.(new Event('complete'))
            })
          },
        }),
      }

      return transaction as unknown as IDBTransaction
    }),
  }

  return {
    openDatabase: vi.fn(async () => database as unknown as IDBDatabase),
  }
}

describe('pwaStorage', () => {
  test('roundtrips and consumes one-shot app state values through IndexedDB', async () => {
    const harness = createFakeIndexedDbHarness()
    const store = createIndexedDbAppStateStore({ openDatabase: harness.openDatabase })

    await store.write('remodul.pwa.login-notice', {
      kind: 'session-expired-work-preserved',
    })

    expect(await store.read('remodul.pwa.login-notice')).toEqual({
      kind: 'session-expired-work-preserved',
    })
    expect(await store.consume('remodul.pwa.login-notice')).toEqual({
      kind: 'session-expired-work-preserved',
    })
    expect(await store.read('remodul.pwa.login-notice')).toBeNull()
  })
})
