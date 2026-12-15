export const PWA_INDEXED_DB_NAME = 'remodul-pwa'
export const PWA_INDEXED_DB_VERSION = 6

export const PWA_INDEXED_DB_STORES = {
  appState: 'appState',
  taskSnapshots: 'taskSnapshots',
  startWorkSnapshots: 'startWorkSnapshots',
  startWorkBlobs: 'startWorkBlobs',
  duringSnapshots: 'duringSnapshots',
  duringBlobs: 'duringBlobs',
  warehousemanReceiptSnapshots: 'warehousemanReceiptSnapshots',
  warehousemanReceiptBlobs: 'warehousemanReceiptBlobs',
} as const

export function hasIndexedDbCapability(): boolean {
  return typeof window !== 'undefined' && !!window.indexedDB
}

export function openPwaIndexedDb(): Promise<IDBDatabase> {
  if (!hasIndexedDbCapability()) {
    return Promise.reject(new Error('IndexedDB is not available in this runtime.'))
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(PWA_INDEXED_DB_NAME, PWA_INDEXED_DB_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.appState)) {
        database.createObjectStore(PWA_INDEXED_DB_STORES.appState, { keyPath: 'key' })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.taskSnapshots)) {
        database.createObjectStore(PWA_INDEXED_DB_STORES.taskSnapshots, { keyPath: 'ownerKey' })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.startWorkSnapshots)) {
        database.createObjectStore(PWA_INDEXED_DB_STORES.startWorkSnapshots, { keyPath: 'key' })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.startWorkBlobs)) {
        const store = database.createObjectStore(PWA_INDEXED_DB_STORES.startWorkBlobs, { keyPath: 'key' })
        store.createIndex('scopeKey', 'scopeKey', { unique: false })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.duringSnapshots)) {
        database.createObjectStore(PWA_INDEXED_DB_STORES.duringSnapshots, { keyPath: 'key' })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.duringBlobs)) {
        const store = database.createObjectStore(PWA_INDEXED_DB_STORES.duringBlobs, { keyPath: 'key' })
        store.createIndex('scopeKey', 'scopeKey', { unique: false })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots)) {
        database.createObjectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptSnapshots, { keyPath: 'key' })
      }

      if (!database.objectStoreNames.contains(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs)) {
        const store = database.createObjectStore(PWA_INDEXED_DB_STORES.warehousemanReceiptBlobs, { keyPath: 'key' })
        store.createIndex('scopeKey', 'scopeKey', { unique: false })
      }

    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
  })
}
