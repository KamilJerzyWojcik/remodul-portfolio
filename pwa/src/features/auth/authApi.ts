import { apiRequest } from '../../shared/api/apiClient'
import type { LoginResponse, MeResponse } from './authTypes'

export async function login(loginValue: string, password: string, signal?: AbortSignal): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ login: loginValue.trim(), password }),
    signal,
  })
}

export async function me(signal?: AbortSignal): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/auth/me', {
    method: 'GET',
    signal,
  })
}

export async function logout(): Promise<void> {
  await apiRequest<void>('/api/auth/logout', { method: 'POST' })
}
