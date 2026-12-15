import { readStorage, removeStorage, writeStorage } from '../../shared/services/localStorageService'

const SESSION_SEEN_VALUE = '1'

export function hasSeenBrowserSession(): boolean {
  return readStorage('authSessionSeen') === SESSION_SEEN_VALUE
}

export function markBrowserSessionSeen(): void {
  writeStorage('authSessionSeen', SESSION_SEEN_VALUE)
}

export function clearBrowserSessionSeen(): void {
  removeStorage('authSessionSeen')
}
