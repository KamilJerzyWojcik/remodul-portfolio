import { useState } from 'react'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { isApiError } from '../auth/authErrors'
import type { AdminAccountRole, AccountListItem } from './adminAccountsApi'
import * as adminAccountsApi from './adminAccountsApi'
import { adminAccountErrorMessageKey, adminPartnershipErrorMessageKey } from './adminErrorMappings'
import type { PartnershipListItem } from './adminPartnershipsApi'
import * as adminPartnershipsApi from './adminPartnershipsApi'

type Translate = (key: string) => string

type UseAdminDashboardModelArgs = {
  t: Translate
}

export function useAdminDashboardModel({ t }: UseAdminDashboardModelArgs) {
  const [accounts, setAccounts] = useState<AccountListItem[] | null>(null)
  const [partnerships, setPartnerships] = useState<PartnershipListItem[] | null>(null)
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null)
  const [generatedForLogin, setGeneratedForLogin] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [partnershipError, setPartnershipError] = useState<string | null>(null)
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null)
  const [busyPartnershipId, setBusyPartnershipId] = useState<string | null>(null)

  const [companyName, setCompanyName] = useState('')
  const [login, setLogin] = useState('')
  const [role, setRole] = useState<AdminAccountRole>('Client')
  const [isCreating, setIsCreating] = useState(false)

  const [clientAccountId, setClientAccountId] = useState('')
  const [contractorAccountId, setContractorAccountId] = useState('')
  const [isCreatingPartnership, setIsCreatingPartnership] = useState(false)

  useAbortableEffect((signal) => {
    adminAccountsApi
      .listAccounts()
      .then((items) => {
        if (signal.aborted) return
        setAccounts(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setAccounts([])
      })

    adminPartnershipsApi
      .listPartnerships()
      .then((items) => {
        if (signal.aborted) return
        setPartnerships(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setPartnerships([])
      })
  }, [])

  async function refreshAccounts() {
  const items = await adminAccountsApi.listAccounts()
    setAccounts(items)
  }

  async function refreshPartnerships() {
  const items = await adminPartnershipsApi.listPartnerships()
    setPartnerships(items)
  }

  async function createAccount() {
    setActionError(null)
    setIsCreating(true)

    try {
      const created = await adminAccountsApi.createAccount(role, companyName, login)
      setGeneratedPassword(created.generatedPassword)
      setGeneratedForLogin(login)
      setCompanyName('')
      setLogin('')
      await refreshAccounts()
    } catch (err: unknown) {
      const key = isApiError(err) ? adminAccountErrorMessageKey(err.code) : adminAccountErrorMessageKey(undefined)
      setActionError(t(key))
    } finally {
      setIsCreating(false)
    }
  }

  async function resetAccountPassword(accountId: string, accountLogin: string) {
  setActionError(null)
    setBusyAccountId(accountId)

    try {
      const response = await adminAccountsApi.resetPassword(accountId)
      setGeneratedPassword(response.generatedPassword)
      setGeneratedForLogin(accountLogin)
      await refreshAccounts()
    } catch {
      setActionError(t('admin.accounts.errors.generic'))
    } finally {
      setBusyAccountId(null)
    }
  }

  async function deactivateAccount(accountId: string) {
  setActionError(null)
    setBusyAccountId(accountId)

    try {
      await adminAccountsApi.deactivateAccount(accountId)
      await refreshAccounts()
    } catch {
      setActionError(t('admin.accounts.errors.generic'))
    } finally {
      setBusyAccountId(null)
    }
  }

  async function createPartnership() {
  setPartnershipError(null)
    setIsCreatingPartnership(true)

    try {
      await adminPartnershipsApi.createPartnership(clientAccountId, contractorAccountId)
      setClientAccountId('')
      setContractorAccountId('')
      await refreshPartnerships()
    } catch (err: unknown) {
      const key = isApiError(err)
        ? adminPartnershipErrorMessageKey(err.code)
        : adminPartnershipErrorMessageKey(undefined)
      setPartnershipError(t(key))
    } finally {
      setIsCreatingPartnership(false)
    }
  }

  async function archivePartnership(partnershipId: string) {
  setPartnershipError(null)
    setBusyPartnershipId(partnershipId)

    try {
      await adminPartnershipsApi.archivePartnership(partnershipId)
      await refreshPartnerships()
    } catch {
      setPartnershipError(t('admin.partnerships.errors.generic'))
    } finally {
      setBusyPartnershipId(null)
    }
  }

  async function restorePartnership(partnershipId: string) {
  setPartnershipError(null)
    setBusyPartnershipId(partnershipId)

    try {
      await adminPartnershipsApi.restorePartnership(partnershipId)
      await refreshPartnerships()
    } catch {
      setPartnershipError(t('admin.partnerships.errors.generic'))
    } finally {
      setBusyPartnershipId(null)
    }
  }

  return {
    accounts,
    partnerships,
    generatedPassword,
    generatedForLogin,
    actionError,
    partnershipError,
    busyAccountId,
    busyPartnershipId,
    companyName,
    login,
    role,
    isCreating,
    clientAccountId,
    contractorAccountId,
    isCreatingPartnership,
    setCompanyName,
    setLogin,
    setRole,
    setClientAccountId,
    setContractorAccountId,
    createAccount,
    resetAccountPassword,
    deactivateAccount,
    createPartnership,
    archivePartnership,
    restorePartnership,
  }
}

