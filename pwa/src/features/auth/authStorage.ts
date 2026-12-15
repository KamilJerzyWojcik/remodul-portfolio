import {
  PWA_STORAGE_KEYS,
  readPwaStateValue,
  removePwaStateValue,
  writePwaStateValue,
} from '../../shared/pwaStorage'
import type { PwaAuthSession } from './authTypes'

export async function readStoredAuthSession(): Promise<PwaAuthSession | null> {
  const rawValue = await readPwaStateValue<Partial<PwaAuthSession> | null>(PWA_STORAGE_KEYS.authSession)
  if (!rawValue || typeof rawValue !== 'object') {
    return null
  }

  try {
    const parsed = rawValue as Partial<PwaAuthSession>
    if (
      typeof parsed.accountId !== 'string'
      || typeof parsed.accountKind !== 'string'
      || typeof parsed.role !== 'string'
      || typeof parsed.companyName !== 'string'
    ) {
      return null
    }

    return {
      accountId: parsed.accountId,
      accountKind: parsed.accountKind,
      role: parsed.role,
      tenantRole: parsed.tenantRole,
      ordersRole: parsed.ordersRole ?? null,
      tenantAccountId: parsed.tenantAccountId ?? null,
      companyName: parsed.companyName,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : null,
    }
  } catch {
    return null
  }
}

export async function writeStoredAuthSession(session: PwaAuthSession): Promise<void> {
  await writePwaStateValue(PWA_STORAGE_KEYS.authSession, session)
}

export async function clearStoredAuthSession(): Promise<void> {
  await removePwaStateValue(PWA_STORAGE_KEYS.authSession)
}
