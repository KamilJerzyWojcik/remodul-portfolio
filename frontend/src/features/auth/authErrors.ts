import { ApiError } from '../../shared/api/apiClient'

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError
}
