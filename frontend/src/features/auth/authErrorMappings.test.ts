import { authErrorMessageKey } from './authErrorMappings'

test('mapuje kody bledow logowania na klucze i18n', () => {
  expect(authErrorMessageKey('INVALID_CREDENTIALS')).toBe('login.errors.invalidCredentials')
  expect(authErrorMessageKey('ACCOUNT_DEACTIVATED')).toBe('login.errors.accountDeactivated')
  expect(authErrorMessageKey('SOMETHING_ELSE')).toBe('login.errors.generic')
  expect(authErrorMessageKey(undefined)).toBe('login.errors.generic')
})
