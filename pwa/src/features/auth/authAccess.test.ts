import { describe, expect, it } from 'vitest'
import { isAllowedPwaOrdersRole } from './authAccess'

describe('isAllowedPwaOrdersRole', () => {
  it('allows worker, partner, warehouseman and coordinator accounts in the role-scoped PWA iteration', () => {
    expect(isAllowedPwaOrdersRole('Pracownik')).toBe(true)
    expect(isAllowedPwaOrdersRole('Partner')).toBe(true)
    expect(isAllowedPwaOrdersRole('Magazynier')).toBe(true)
    expect(isAllowedPwaOrdersRole('Koordynator')).toBe(true)
  })

  it('blocks all other roles and missing values', () => {
    expect(isAllowedPwaOrdersRole('Klient')).toBe(false)
    expect(isAllowedPwaOrdersRole('Specjalista')).toBe(false)
    expect(isAllowedPwaOrdersRole('Podwykonawca')).toBe(false)
    expect(isAllowedPwaOrdersRole('Wykonawca')).toBe(false)
    expect(isAllowedPwaOrdersRole(null)).toBe(false)
    expect(isAllowedPwaOrdersRole(undefined)).toBe(false)
  })
})
