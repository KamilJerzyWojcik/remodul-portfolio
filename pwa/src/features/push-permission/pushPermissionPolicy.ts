const DEFAULT_PERMISSION_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000
const DENIED_PERMISSION_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000

export type PushPermissionPromptState =
  | { kind: 'hidden'; canRequestPermission: false }
  | { kind: 'enable'; canRequestPermission: true }
  | { kind: 'ios-install'; canRequestPermission: false }
  | { kind: 'settings'; canRequestPermission: false }

export type PushPermissionPromptInput = {
  supported: boolean
  permission: NotificationPermission
  isIos: boolean
  isStandalone: boolean
  nowUtcMs: number
  defaultDismissedAtUtcMs: number | null
  deniedDismissedAtUtcMs: number | null
}

function isCooldownActive(dismissedAtUtcMs: number | null, cooldownMs: number, nowUtcMs: number) {
  return dismissedAtUtcMs !== null && nowUtcMs - dismissedAtUtcMs < cooldownMs
}

export function getPushPermissionPromptState(input: PushPermissionPromptInput): PushPermissionPromptState {
  if (!input.supported || input.permission === 'granted') {
    return { kind: 'hidden', canRequestPermission: false }
  }

  if (input.permission === 'denied') {
    if (isCooldownActive(input.deniedDismissedAtUtcMs, DENIED_PERMISSION_COOLDOWN_MS, input.nowUtcMs)) {
      return { kind: 'hidden', canRequestPermission: false }
    }

    return { kind: 'settings', canRequestPermission: false }
  }

  if (input.isIos && !input.isStandalone) {
    if (isCooldownActive(input.defaultDismissedAtUtcMs, DEFAULT_PERMISSION_COOLDOWN_MS, input.nowUtcMs)) {
      return { kind: 'hidden', canRequestPermission: false }
    }

    return { kind: 'ios-install', canRequestPermission: false }
  }

  if (isCooldownActive(input.defaultDismissedAtUtcMs, DEFAULT_PERMISSION_COOLDOWN_MS, input.nowUtcMs)) {
    return { kind: 'hidden', canRequestPermission: false }
  }

  return { kind: 'enable', canRequestPermission: true }
}
