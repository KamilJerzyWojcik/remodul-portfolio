import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import * as adminAccountsApi from './adminAccountsApi'
import * as adminPartnershipsApi from './adminPartnershipsApi'
import { useAdminDashboardModel } from './useAdminDashboardModel'

vi.mock('./adminAccountsApi', () => ({
  listAccounts: vi.fn(),
  createAccount: vi.fn(),
  resetPassword: vi.fn(),
  deactivateAccount: vi.fn(),
}))

vi.mock('./adminPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
  createPartnership: vi.fn(),
  archivePartnership: vi.fn(),
  restorePartnership: vi.fn(),
}))

describe('useAdminDashboardModel', () => {
  function renderModel() {
    return renderHook(() =>
      useAdminDashboardModel({        t: (key) => `t:${key}`,
      }),
    )
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(adminAccountsApi.listAccounts).mockResolvedValue([
      {
        accountId: 'account-1',
        companyName: 'Klient Tenant',
        login: 'client_owner',
        role: 'Client',
        status: 'Active',
      },
    ])
    vi.mocked(adminPartnershipsApi.listPartnerships).mockResolvedValue([
      {
        partnershipId: 'partnership-1',
        clientAccountId: 'client-1',
        contractorAccountId: 'contractor-1',
        isArchived: false,
        clientCompanyName: 'Klient Tenant',
        contractorCompanyName: 'Wykonawca Tenant',
      },
    ])
    vi.mocked(adminAccountsApi.createAccount).mockResolvedValue({
      accountId: 'account-2',
      generatedPassword: 'NEW_PASS_1',
    })
    vi.mocked(adminAccountsApi.resetPassword).mockResolvedValue({
      generatedPassword: 'RESET_PASS_2',
    })
    vi.mocked(adminAccountsApi.deactivateAccount).mockResolvedValue()
    vi.mocked(adminPartnershipsApi.createPartnership).mockResolvedValue({
      partnershipId: 'partnership-2',
    })
    vi.mocked(adminPartnershipsApi.archivePartnership).mockResolvedValue()
    vi.mocked(adminPartnershipsApi.restorePartnership).mockResolvedValue()
  })

  test('loads initial admin data and refreshes accounts after create + reset password', async () => {
    const { result } = renderModel()

    await waitFor(() => expect(result.current.accounts).toHaveLength(1))
    await waitFor(() => expect(result.current.partnerships).toHaveLength(1))

    act(() => {
      result.current.setCompanyName('Nowy Klient')
      result.current.setLogin('nowy_klient')
    })

    await act(async () => {
      await result.current.createAccount()
    })

    expect(adminAccountsApi.createAccount).toHaveBeenCalledWith('Client', 'Nowy Klient', 'nowy_klient')
    await waitFor(() => expect(result.current.generatedPassword).toBe('NEW_PASS_1'))
    expect(result.current.generatedForLogin).toBe('nowy_klient')
    expect(result.current.companyName).toBe('')
    expect(result.current.login).toBe('')

    await act(async () => {
      await result.current.resetAccountPassword('account-1', 'client_owner')
    })

    expect(adminAccountsApi.resetPassword).toHaveBeenCalledWith('account-1')
    await waitFor(() => expect(result.current.generatedPassword).toBe('RESET_PASS_2'))
    expect(result.current.generatedForLogin).toBe('client_owner')
    expect(result.current.busyAccountId).toBeNull()
    expect(adminAccountsApi.listAccounts).toHaveBeenCalledTimes(3)
  })

  test('maps account and partnership API errors to translated i18n keys', async () => {
    vi.mocked(adminAccountsApi.createAccount).mockRejectedValue(
      new ApiError('login taken', 409, 'LOGIN_ALREADY_EXISTS'),
    )
    vi.mocked(adminPartnershipsApi.createPartnership).mockRejectedValue(
      new ApiError('duplicate', 409, 'PARTNERSHIP_ALREADY_EXISTS'),
    )

    const { result } = renderModel()

    await waitFor(() => expect(result.current.accounts).toHaveLength(1))

    act(() => {
      result.current.setCompanyName('Duplikat')
      result.current.setLogin('duplikat')
      result.current.setClientAccountId('client-1')
      result.current.setContractorAccountId('contractor-1')
    })

    await act(async () => {
      await result.current.createAccount()
    })
    expect(result.current.actionError).toBe('t:admin.accounts.errors.loginTaken')

    await act(async () => {
      await result.current.createPartnership()
    })
    expect(result.current.partnershipError).toBe('t:admin.partnerships.errors.duplicate')
  })

  test('deactivate/archive/restore manage busy state and generic error mapping', async () => {
    vi.mocked(adminAccountsApi.deactivateAccount).mockRejectedValue(new Error('network down'))
    vi.mocked(adminPartnershipsApi.archivePartnership).mockRejectedValue(new Error('archive failed'))

    const { result } = renderModel()

    await waitFor(() => expect(result.current.partnerships).toHaveLength(1))

    await act(async () => {
      await result.current.deactivateAccount('account-1')
    })
    expect(adminAccountsApi.deactivateAccount).toHaveBeenCalledWith('account-1')
    expect(result.current.busyAccountId).toBeNull()
    expect(result.current.actionError).toBe('t:admin.accounts.errors.generic')

    await act(async () => {
      await result.current.archivePartnership('partnership-1')
    })
    expect(adminPartnershipsApi.archivePartnership).toHaveBeenCalledWith('partnership-1')
    expect(result.current.busyPartnershipId).toBeNull()
    expect(result.current.partnershipError).toBe('t:admin.partnerships.errors.generic')

    await act(async () => {
      await result.current.restorePartnership('partnership-1')
    })
    expect(adminPartnershipsApi.restorePartnership).toHaveBeenCalledWith('partnership-1')
    expect(result.current.busyPartnershipId).toBeNull()
    expect(adminPartnershipsApi.listPartnerships).toHaveBeenCalledTimes(2)
  })

  test('createPartnership clears selection and refreshes list on success', async () => {
    const { result } = renderModel()

    await waitFor(() => expect(result.current.partnerships).toHaveLength(1))

    act(() => {
      result.current.setClientAccountId('client-1')
      result.current.setContractorAccountId('contractor-1')
    })

    await act(async () => {
      await result.current.createPartnership()
    })

    expect(adminPartnershipsApi.createPartnership).toHaveBeenCalledWith('client-1', 'contractor-1')
    expect(result.current.clientAccountId).toBe('')
    expect(result.current.contractorAccountId).toBe('')
    expect(result.current.isCreatingPartnership).toBe(false)
    expect(adminPartnershipsApi.listPartnerships).toHaveBeenCalledTimes(2)
  })
})
