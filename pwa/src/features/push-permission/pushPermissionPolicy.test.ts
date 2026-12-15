import { getPushPermissionPromptState, type PushPermissionPromptState } from './pushPermissionPolicy'

function expectPromptKind(state: PushPermissionPromptState, kind: PushPermissionPromptState['kind']) {
  expect(state.kind).toBe(kind)
}

test('shows enable prompt on cold start when web push is supported and permission is default', () => {
  const state = getPushPermissionPromptState({
    supported: true,
    permission: 'default',
    isIos: false,
    isStandalone: true,
    nowUtcMs: Date.UTC(2026, 3, 9, 8, 0, 0),
    defaultDismissedAtUtcMs: null,
    deniedDismissedAtUtcMs: null,
  })

  expectPromptKind(state, 'enable')
  expect(state.canRequestPermission).toBe(true)
})

test('suppresses enable prompt during the default-permission cooldown window', () => {
  const nowUtcMs = Date.UTC(2026, 3, 9, 8, 0, 0)
  const state = getPushPermissionPromptState({
    supported: true,
    permission: 'default',
    isIos: false,
    isStandalone: true,
    nowUtcMs,
    defaultDismissedAtUtcMs: nowUtcMs - 2 * 24 * 60 * 60 * 1000,
    deniedDismissedAtUtcMs: null,
  })

  expectPromptKind(state, 'hidden')
})

test('shows install guidance on iOS until the PWA is opened from the home screen', () => {
  const state = getPushPermissionPromptState({
    supported: true,
    permission: 'default',
    isIos: true,
    isStandalone: false,
    nowUtcMs: Date.UTC(2026, 3, 9, 8, 0, 0),
    defaultDismissedAtUtcMs: null,
    deniedDismissedAtUtcMs: null,
  })

  expectPromptKind(state, 'ios-install')
  expect(state.canRequestPermission).toBe(false)
})

test('shows settings guidance after a denied permission once the denied cooldown expires', () => {
  const nowUtcMs = Date.UTC(2026, 3, 9, 8, 0, 0)
  const state = getPushPermissionPromptState({
    supported: true,
    permission: 'denied',
    isIos: false,
    isStandalone: true,
    nowUtcMs,
    defaultDismissedAtUtcMs: null,
    deniedDismissedAtUtcMs: nowUtcMs - 31 * 24 * 60 * 60 * 1000,
  })

  expectPromptKind(state, 'settings')
  expect(state.canRequestPermission).toBe(false)
})

test('hides the prompt entirely when the browser does not support web push', () => {
  const state = getPushPermissionPromptState({
    supported: false,
    permission: 'default',
    isIos: false,
    isStandalone: true,
    nowUtcMs: Date.UTC(2026, 3, 9, 8, 0, 0),
    defaultDismissedAtUtcMs: null,
    deniedDismissedAtUtcMs: null,
  })

  expectPromptKind(state, 'hidden')
})
