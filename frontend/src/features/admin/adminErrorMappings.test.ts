import { adminAccountErrorMessageKey, adminPartnershipErrorMessageKey } from './adminErrorMappings'

test('mapuje kody bledow kont admina', () => {
  expect(adminAccountErrorMessageKey('LOGIN_ALREADY_EXISTS')).toBe('admin.accounts.errors.loginTaken')
  expect(adminAccountErrorMessageKey('OTHER')).toBe('admin.accounts.errors.generic')
})

test('mapuje kody bledow partnerstw admina', () => {
  expect(adminPartnershipErrorMessageKey('PARTNERSHIP_ALREADY_EXISTS')).toBe('admin.partnerships.errors.duplicate')
  expect(adminPartnershipErrorMessageKey('OTHER')).toBe('admin.partnerships.errors.generic')
})
