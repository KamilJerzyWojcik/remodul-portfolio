import { useI18n } from '../../i18n/I18nProvider'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { Select } from '../../shared/ui/Select'
import { useAdminDashboardModel } from './useAdminDashboardModel'

export function AdminDashboardPage() {
  const { t } = useI18n()
  const {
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
  } = useAdminDashboardModel({ t })

  return (
    <Card testId="admin-page">
      <div className="text-sm text-muted">{t('dashboard.admin.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('dashboard.admin.title')}</h1>

      <section className="mt-8">
        <div className="text-sm font-medium text-ink">{t('admin.accounts.title')}</div>

        <form
          className="mt-4 grid gap-3 rounded-surface border border-border bg-surface2 p-4 md:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault()
            await createAccount()
          }}
        >
          <Input
            id="companyName"
            testId="admin-create-companyName"
            label={t('admin.accounts.companyNameLabel')}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
          />
          <Input
            id="login"
            testId="admin-create-login"
            label={t('admin.accounts.loginLabel')}
            autoComplete="off"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
          />

          <div className="flex flex-col justify-end gap-2">
            <div className="text-sm font-medium text-ink">{t('admin.accounts.roleLabel')}</div>
            <div className="flex gap-2">
              <RoleToggle
                testId="admin-create-role-client"
                active={role === 'Client'}
                label={t('admin.accounts.roleClient')}
                onClick={() => setRole('Client')}
              />
              <RoleToggle
                testId="admin-create-role-contractor"
                active={role === 'Contractor'}
                label={t('admin.accounts.roleContractor')}
                onClick={() => setRole('Contractor')}
              />
            </div>
          </div>

          {actionError ? (
            <div
              data-testid="admin-action-error"
              role="alert"
              className="md:col-span-3 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {actionError}
            </div>
          ) : null}

          <div className="md:col-span-3 flex items-center justify-end gap-2">
            <Button testId="admin-create-submit" type="submit" disabled={isCreating}>
              {t('admin.accounts.generatePassword')}
            </Button>
          </div>
        </form>

        {generatedPassword ? (
          <div
            data-testid="admin-generated-password"
            className="mt-4 flex flex-col gap-2 rounded-surface border border-border bg-surface2 p-4 md:flex-row md:items-center md:justify-between"
          >
            <div className="text-sm">
              <div className="font-medium text-ink">{t('admin.accounts.generatedPasswordTitle')}</div>
              <div className="mt-1 text-muted">
                {generatedForLogin ? (
                  <span>
                    {t('admin.accounts.generatedFor')} <span className="font-mono">{generatedForLogin}</span>
                  </span>
                ) : null}
              </div>
              <code
                data-testid="admin-generated-password-value"
                className="mt-2 inline-block rounded-control border border-border bg-surface px-2 py-1 font-mono text-sm text-ink"
              >
                {generatedPassword}
              </code>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                testId="admin-generated-password-copy"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(generatedPassword)
                  } catch {
                    // Ignore clipboard failures; user can still copy manually.
                  }
                }}
              >
                {t('admin.accounts.copy')}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-6 overflow-auto rounded-surface border border-border">
          <table data-testid="admin-accounts-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('admin.accounts.table.companyName')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.accounts.table.login')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.accounts.table.role')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.accounts.table.status')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.accounts.table.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(accounts ?? []).map((a) => (
                <tr
                  key={a.accountId}
                  data-testid="admin-account-row"
                  data-account-id={a.accountId}
                  data-account-login={a.login}
                  data-account-status={a.status}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 text-ink">{a.companyName}</td>
                  <td className="px-4 py-3 text-ink">{a.login}</td>
                  <td className="px-4 py-3 text-ink">{a.role}</td>
                  <td data-testid="admin-account-status" className="px-4 py-3 text-ink">
                    {a.status}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        testId="admin-account-reset"
                        disabled={busyAccountId === a.accountId}
                        onClick={() => resetAccountPassword(a.accountId, a.login)}
                      >
                        {t('admin.accounts.table.reset')}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        testId="admin-account-deactivate"
                        disabled={a.status === 'Deactivated' || busyAccountId === a.accountId}
                        onClick={() => deactivateAccount(a.accountId)}
                      >
                        {t('admin.accounts.table.deactivate')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}

              {accounts?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={5}>
                    {t('admin.accounts.table.empty')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <div className="text-sm font-medium text-ink">{t('admin.partnerships.title')}</div>

        <form
          className="mt-4 grid gap-3 rounded-surface border border-border bg-surface2 p-4 md:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault()
            await createPartnership()
          }}
        >
          <Select
            id="partnershipClient"
            testId="admin-partnership-client"
            label={t('admin.partnerships.clientLabel')}
            value={clientAccountId}
            onChange={(e) => setClientAccountId(e.target.value)}
          >
            <option value="">{t('admin.partnerships.selectPlaceholder')}</option>
            {(accounts ?? [])
              .filter((a) => a.role === 'Client' && a.status === 'Active')
              .map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.companyName} ({a.login})
                </option>
              ))}
          </Select>

          <Select
            id="partnershipContractor"
            testId="admin-partnership-contractor"
            label={t('admin.partnerships.contractorLabel')}
            value={contractorAccountId}
            onChange={(e) => setContractorAccountId(e.target.value)}
          >
            <option value="">{t('admin.partnerships.selectPlaceholder')}</option>
            {(accounts ?? [])
              .filter((a) => a.role === 'Contractor' && a.status === 'Active')
              .map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.companyName} ({a.login})
                </option>
              ))}
          </Select>

          <div className="flex flex-col justify-end gap-2">
            <Button
              testId="admin-partnership-create"
              type="submit"
              disabled={!clientAccountId || !contractorAccountId || isCreatingPartnership}
            >
              {t('admin.partnerships.create')}
            </Button>
          </div>

          {partnershipError ? (
            <div
              data-testid="admin-partnership-error"
              role="alert"
              className="md:col-span-3 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {partnershipError}
            </div>
          ) : null}
        </form>

        <div className="mt-6 overflow-auto rounded-surface border border-border">
          <table data-testid="admin-partnerships-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('admin.partnerships.table.client')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.partnerships.table.contractor')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.partnerships.table.status')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.partnerships.table.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(partnerships ?? []).map((p) => (
                <tr
                  key={p.partnershipId}
                  data-testid="admin-partnership-row"
                  data-partnership-id={p.partnershipId}
                  data-client-account-id={p.clientAccountId}
                  data-contractor-account-id={p.contractorAccountId}
                  data-is-archived={String(p.isArchived)}
                  className={['border-t border-border', p.isArchived ? 'opacity-70' : ''].filter(Boolean).join(' ')}
                >
                  <td className="px-4 py-3 text-ink">{p.clientCompanyName}</td>
                  <td className="px-4 py-3 text-ink">{p.contractorCompanyName}</td>
                  <td className="px-4 py-3 text-ink">
                    {p.isArchived ? t('admin.partnerships.status.archived') : t('admin.partnerships.status.active')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {p.isArchived ? (
                        <Button
                          type="button"
                          variant="secondary"
                          testId="admin-partnership-restore"
                          disabled={busyPartnershipId === p.partnershipId}
                          onClick={() => restorePartnership(p.partnershipId)}
                        >
                          {t('admin.partnerships.table.restore')}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          testId="admin-partnership-archive"
                          disabled={busyPartnershipId === p.partnershipId}
                          onClick={() => archivePartnership(p.partnershipId)}
                        >
                          {t('admin.partnerships.table.archive')}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {partnerships?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={4}>
                    {t('admin.partnerships.table.empty')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </Card>
  )
}

function RoleToggle({
  testId,
  active,
  label,
  onClick,
}: {
  testId: string
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      className={[
        'rounded-control border px-3 py-2 text-sm font-medium transition',
        active ? 'border-primary/40 bg-primary/10 text-ink' : 'border-border bg-surface text-muted hover:text-ink',
      ].join(' ')}
      aria-pressed={active}
      onClick={onClick}
    >
      {label}
    </button>
  )
}
