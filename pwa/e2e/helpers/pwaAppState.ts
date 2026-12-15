import type { Page } from '@playwright/test'
import {
  PWA_INDEXED_DB_NAME,
  PWA_INDEXED_DB_STORES,
  PWA_INDEXED_DB_VERSION,
} from '../../src/shared/pwaIndexedDb'

const PWA_APP_STATE_STORE = PWA_INDEXED_DB_STORES.appState

export const PWA_APP_STATE_KEYS = {
  language: 'remodul.pwa.lang',
  authSession: 'remodul.pwa.auth-session',
  pushDefaultDismissedAt: 'remodul.pwa.push.default-dismissed-at',
  pushDeniedDismissedAt: 'remodul.pwa.push.denied-dismissed-at',
} as const

export async function writeIndexedDbAppStateValues(
  page: Page,
  entries: Record<string, unknown>,
) {
  await page.evaluate(
    async ({
      dbName,
      version,
      storeName,
      records,
    }) => {
      await new Promise<void>((resolve, reject) => {
        const request = window.indexedDB.open(dbName, version)

        request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
        request.onsuccess = () => {
          const database = request.result
          const transaction = database.transaction(storeName, 'readwrite')
          const objectStore = transaction.objectStore(storeName)

          for (const [key, value] of Object.entries(records)) {
            objectStore.put({ key, value })
          }

          transaction.oncomplete = () => {
            database.close()
            resolve()
          }
          transaction.onerror = () => {
            database.close()
            reject(transaction.error ?? new Error('Unable to write app state'))
          }
        }
      })
    },
    {
      dbName: PWA_INDEXED_DB_NAME,
      version: PWA_INDEXED_DB_VERSION,
      storeName: PWA_APP_STATE_STORE,
      records: entries,
    },
  )
}

export async function readIndexedDbAppStateValue(page: Page, key: string) {
  return await page.evaluate(
    async ({
      dbName,
      version,
      storeName,
      storageKey,
    }) => {
      return await new Promise<unknown | null>((resolve, reject) => {
        const request = window.indexedDB.open(dbName, version)

        request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
        request.onsuccess = () => {
          const database = request.result
          const transaction = database.transaction(storeName, 'readonly')
          const objectStore = transaction.objectStore(storeName)
          const getRequest = objectStore.get(storageKey)

          getRequest.onerror = () => {
            database.close()
            reject(getRequest.error ?? new Error('Unable to read app state'))
          }

          getRequest.onsuccess = () => {
            const record = getRequest.result as { key: string; value: unknown } | undefined
            database.close()
            resolve(record?.value ?? null)
          }
        }
      })
    },
    {
      dbName: PWA_INDEXED_DB_NAME,
      version: PWA_INDEXED_DB_VERSION,
      storeName: PWA_APP_STATE_STORE,
      storageKey: key,
    },
  )
}
