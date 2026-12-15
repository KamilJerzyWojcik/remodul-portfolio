import { openPwaIndexedDb, PWA_INDEXED_DB_STORES } from './pwaIndexedDb'

export const PWA_STORAGE_KEYS = {
  language: 'remodul.pwa.lang',
  theme: 'remodul.pwa.theme',
  authSession: 'remodul.pwa.auth-session',
  authLoginNotice: 'remodul.pwa.login-notice',
  installationId: 'remodul.pwa.installation-id',
  pushDefaultDismissedAt: 'remodul.pwa.push.default-dismissed-at',
  pushDeniedDismissedAt: 'remodul.pwa.push.denied-dismissed-at',
  pushLastSyncedAt: 'remodul.pwa.push.last-sync-at',
  updateDismissed: 'remodul.pwa.update.dismissed',
  taskScrollRestore: 'remodul.pwa.tasks.scroll-y',
} as const

type AppStateRecord = {
  key: string
  value: unknown
}

type PwaAppStateStore = {
  read: <T>(key: string) => Promise<T | null>
  write: <T>(key: string, value: T) => Promise<void>
  remove: (key: string) => Promise<void>
  consume: <T>(key: string) => Promise<T | null>
}

type IndexedDbAppStateStoreOptions = {
  openDatabase?: () => Promise<IDBDatabase>
}

function cloneValue<T>(value: T): T {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value)
  }

  return JSON.parse(JSON.stringify(value)) as T
}

function createMemoryAppStateStore(): PwaAppStateStore {
  const records = new Map<string, unknown>()

  return {
    async read<T>(key: string) {
      return records.has(key) ? cloneValue(records.get(key) as T) : null
    },
    async write<T>(key: string, value: T) {
      records.set(key, cloneValue(value))
    },
    async remove(key: string) {
      records.delete(key)
    },
    async consume<T>(key: string) {
      if (!records.has(key)) {
        return null
      }

      const value = cloneValue(records.get(key) as T)
      records.delete(key)
      return value
    },
  }
}

export function createIndexedDbAppStateStore(
  options: IndexedDbAppStateStoreOptions = {},
): PwaAppStateStore {
  const openDatabase = options.openDatabase ?? openPwaIndexedDb
  const fallbackStore = createMemoryAppStateStore()
  let persistentModePromise: Promise<boolean> | null = null

  async function canUsePersistentStore(): Promise<boolean> {
    if (!persistentModePromise) {
      persistentModePromise = (async () => {
        try {
          const database = await openDatabase()
          database.close()
          return true
        } catch {
          return false
        }
      })()
    }

    return await persistentModePromise
  }

  return {
    async read<T>(key: string) {
      if (!(await canUsePersistentStore())) {
        return await fallbackStore.read<T>(key)
      }

      try {
        const database = await openDatabase()
        return await new Promise<T | null>((resolve, reject) => {
          const transaction = database.transaction(PWA_INDEXED_DB_STORES.appState, 'readonly')
          const store = transaction.objectStore(PWA_INDEXED_DB_STORES.appState)
          const request = store.get(key)

          request.onsuccess = () => {
            const record = request.result as AppStateRecord | undefined
            resolve(record ? cloneValue(record.value as T) : null)
          }
          request.onerror = () => reject(request.error ?? new Error('Unable to read app state'))
          transaction.oncomplete = () => database.close()
          transaction.onerror = () => database.close()
        })
      } catch {
        return await fallbackStore.read<T>(key)
      }
    },
    async write<T>(key: string, value: T) {
      if (!(await canUsePersistentStore())) {
        await fallbackStore.write(key, value)
        return
      }

      try {
        const database = await openDatabase()
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction(PWA_INDEXED_DB_STORES.appState, 'readwrite')
          const store = transaction.objectStore(PWA_INDEXED_DB_STORES.appState)
          store.put({
            key,
            value: cloneValue(value),
          } satisfies AppStateRecord)

          transaction.oncomplete = () => {
            database.close()
            resolve()
          }
          transaction.onerror = () => {
            database.close()
            reject(transaction.error ?? new Error('Unable to write app state'))
          }
        })
      } catch {
        await fallbackStore.write(key, value)
      }
    },
    async remove(key: string) {
      if (!(await canUsePersistentStore())) {
        await fallbackStore.remove(key)
        return
      }

      try {
        const database = await openDatabase()
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction(PWA_INDEXED_DB_STORES.appState, 'readwrite')
          const store = transaction.objectStore(PWA_INDEXED_DB_STORES.appState)
          store.delete(key)

          transaction.oncomplete = () => {
            database.close()
            resolve()
          }
          transaction.onerror = () => {
            database.close()
            reject(transaction.error ?? new Error('Unable to delete app state'))
          }
        })
      } catch {
        await fallbackStore.remove(key)
      }
    },
    async consume<T>(key: string) {
      const value = await this.read<T>(key)
      if (value === null) {
        return null
      }

      await this.remove(key)
      return value
    },
  }
}

export const appStateStore = createIndexedDbAppStateStore()

export function getUpdateDismissedStorageKey(releaseId: string, reason: string): string {
  return `${PWA_STORAGE_KEYS.updateDismissed}.${encodeURIComponent(releaseId)}.${reason}`
}

export async function readPwaStateValue<T>(key: string): Promise<T | null> {
  return await appStateStore.read<T>(key)
}

export async function writePwaStateValue<T>(key: string, value: T): Promise<void> {
  await appStateStore.write(key, value)
}

export async function removePwaStateValue(key: string): Promise<void> {
  await appStateStore.remove(key)
}

export async function consumePwaStateValue<T>(key: string): Promise<T | null> {
  return await appStateStore.consume<T>(key)
}
