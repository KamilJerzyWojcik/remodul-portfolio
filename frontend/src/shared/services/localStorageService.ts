export type StorageKey = 'theme' | 'language' | 'authSessionSeen'

export const STORAGE_KEY_MAP: Record<StorageKey, string> = {
  theme: 'remodul.theme',
  language: 'remodul.lang',
  authSessionSeen: 'remodul.auth.session-seen',
}

function resolveRawKey(key: StorageKey): string {
  return STORAGE_KEY_MAP[key]
}

export function readStorageRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function readStorage(key: StorageKey): string | null {
  return readStorageRaw(resolveRawKey(key))
}

export function writeStorageRaw(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage failures to keep UI functional in restricted environments.
  }
}

export function writeStorage(key: StorageKey, value: string): void {
  writeStorageRaw(resolveRawKey(key), value)
}

export function removeStorageRaw(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Ignore storage failures to keep UI functional in restricted environments.
  }
}

export function removeStorage(key: StorageKey): void {
  removeStorageRaw(resolveRawKey(key))
}
