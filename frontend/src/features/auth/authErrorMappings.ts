export function authErrorMessageKey(code: string | undefined): string {
  if (code === 'INVALID_CREDENTIALS') return 'login.errors.invalidCredentials'
  if (code === 'ACCOUNT_DEACTIVATED') return 'login.errors.accountDeactivated'
  return 'login.errors.generic'
}
