export function adminAccountErrorMessageKey(code: string | undefined): string {
  if (code === 'LOGIN_ALREADY_EXISTS') return 'admin.accounts.errors.loginTaken'
  return 'admin.accounts.errors.generic'
}

export function adminPartnershipErrorMessageKey(code: string | undefined): string {
  if (code === 'PARTNERSHIP_ALREADY_EXISTS') return 'admin.partnerships.errors.duplicate'
  return 'admin.partnerships.errors.generic'
}
