export const AUTH_INVALIDATED_EVENT = 'remodul:auth-invalidated'

export function notifyAuthInvalidated(): void {
  if (typeof window === 'undefined') {
    return
  }

  window.dispatchEvent(new CustomEvent(AUTH_INVALIDATED_EVENT))
}
