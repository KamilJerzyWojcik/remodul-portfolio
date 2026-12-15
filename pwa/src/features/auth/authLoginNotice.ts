import {
  consumePwaStateValue,
  removePwaStateValue,
  writePwaStateValue,
} from '../../shared/pwaStorage'

const LOGIN_NOTICE_STORAGE_KEY = 'remodul.pwa.login-notice'

export type AuthLoginNotice = {
  kind: 'session-expired-work-preserved'
}

function normalizeAuthLoginNotice(rawValue: Partial<AuthLoginNotice> | null): AuthLoginNotice | null {
  try {
    const parsed = rawValue as { kind?: string } | null
    if (!parsed) {
      return null
    }

    if (parsed.kind === 'session-expired-work-preserved') {
      return { kind: 'session-expired-work-preserved' }
    }

    return null
  } catch {
    return null
  }
}

export async function consumeAuthLoginNotice(): Promise<AuthLoginNotice | null> {
  return normalizeAuthLoginNotice(
    await consumePwaStateValue<Partial<AuthLoginNotice> | null>(LOGIN_NOTICE_STORAGE_KEY),
  )
}

export async function writeAuthLoginNotice(notice: AuthLoginNotice): Promise<void> {
  await writePwaStateValue(LOGIN_NOTICE_STORAGE_KEY, notice)
}

export async function clearAuthLoginNotice(): Promise<void> {
  await removePwaStateValue(LOGIN_NOTICE_STORAGE_KEY)
}
