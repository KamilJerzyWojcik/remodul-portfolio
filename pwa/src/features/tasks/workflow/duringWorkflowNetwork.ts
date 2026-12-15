import { ApiError } from '../../../shared/api/apiClient'

// Shared offline detection for the During (K2) workflow. The browser's navigator.onLine
// is the primary signal; a thrown ApiError with status 0 / NETWORK_ERROR (or a bare
// "Network error") is the secondary signal for requests that fail mid-flight.

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

export function isDuringNetworkFailure(error: unknown): boolean {
  if (isBrowserOffline()) {
    return true
  }

  if (error instanceof ApiError) {
    return error.status === 0 || error.code === 'NETWORK_ERROR'
  }

  return error instanceof Error && error.message === 'Network error'
}
