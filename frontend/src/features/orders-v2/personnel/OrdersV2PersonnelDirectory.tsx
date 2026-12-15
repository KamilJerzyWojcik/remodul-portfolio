import { useMemo, useState } from 'react'
import { Edit2, KeyRound, Plus, UserX } from 'lucide-react'
import { useI18n } from '../../../i18n/I18nProvider'
import { useAbortableEffect } from '../../../shared/hooks/useAbortableEffect'
import { Badge } from '../../../shared/ui/Badge'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '../../../shared/ui/Sheet'
import { OrdersV2GeneratedPasswordPanel } from '../OrdersV2GeneratedPasswordPanel'

export type OrdersV2PersonnelDirectoryItem = {
  id: string
  firstName: string
  lastName: string
  phone: string
  email: string
  isActive: boolean
}

export type OrdersV2PersonnelDirectoryInput = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type OrdersV2PersonnelDirectoryCreateResult = OrdersV2PersonnelDirectoryItem & {
  generatedPassword?: string
}

export type OrdersV2PersonnelDirectoryConfig = {
  pageTestId: string
  baseTestId: string
  titleKey: string
  addKey: string
  emptyKey: string
  tablePersonKey: string
  operations: {
    list: () => Promise<OrdersV2PersonnelDirectoryItem[]>
    create: (input: OrdersV2PersonnelDirectoryInput) => Promise<OrdersV2PersonnelDirectoryCreateResult>
    update: (id: string, input: OrdersV2PersonnelDirectoryInput) => Promise<OrdersV2PersonnelDirectoryItem>
    resetPassword: (id: string) => Promise<{ generatedPassword: string }>
    deactivate: (id: string) => Promise<OrdersV2PersonnelDirectoryItem>
  }
}

type FilterStatus = 'active' | 'inactive' | 'all'

const emptyForm: OrdersV2PersonnelDirectoryInput = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
}

export function OrdersV2PersonnelDirectory({ config }: { config: OrdersV2PersonnelDirectoryConfig }) {
  const { t } = useI18n()
  const [items, setItems] = useState<OrdersV2PersonnelDirectoryItem[]>([])
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<OrdersV2PersonnelDirectoryInput>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<string[]>([])
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null)
  const [generatedForEmail, setGeneratedForEmail] = useState<string | null>(null)

  async function loadItems() {
    const nextItems = await config.operations.list()
    setItems(nextItems)
  }

  useAbortableEffect((signal) => {
    loadItems().catch((err: unknown) => {
      if (signal.aborted) return
      setError(err instanceof Error ? err.message : 'UNKNOWN_ERROR')
    })
  }, [config])

  const activeCount = items.filter((item) => item.isActive).length
  const filteredItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (filterStatus === 'active' && !item.isActive) return false
      if (filterStatus === 'inactive' && item.isActive) return false
      if (!normalizedQuery) return true

      return [
        item.firstName,
        item.lastName,
        item.phone,
        item.email,
      ].some((value) => value.toLowerCase().includes(normalizedQuery))
    })
  }, [filterStatus, items, searchQuery])

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm)
    setFieldErrors([])
    setError(null)
    setGeneratedPassword(null)
    setGeneratedForEmail(null)
    setIsFormOpen(true)
  }

  function openEdit(item: OrdersV2PersonnelDirectoryItem) {
    setEditingId(item.id)
    setForm({
      firstName: item.firstName,
      lastName: item.lastName,
      phone: item.phone,
      email: item.email,
    })
    setFieldErrors([])
    setError(null)
    setGeneratedPassword(null)
    setGeneratedForEmail(null)
    setIsFormOpen(true)
  }

  function validateForm() {
    const missing = Object.entries(form)
      .filter(([, value]) => value.trim().length === 0)
      .map(([field]) => field)
    setFieldErrors(missing)
    return missing.length === 0
  }

  async function submit() {
    setError(null)
    setGeneratedPassword(null)
    setGeneratedForEmail(null)
    if (!validateForm()) return

    try {
      if (editingId) {
        await config.operations.update(editingId, form)
        setIsFormOpen(false)
      } else {
        const response = await config.operations.create(form)
        if (response.generatedPassword) {
          setGeneratedPassword(response.generatedPassword)
          setGeneratedForEmail(response.email)
        }
        setIsFormOpen(false)
      }

      setForm(emptyForm)
      setEditingId(null)
      await loadItems()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'UNKNOWN_ERROR')
    }
  }

  async function resetPassword(item: OrdersV2PersonnelDirectoryItem) {
    setError(null)
    try {
      const response = await config.operations.resetPassword(item.id)
      setGeneratedPassword(response.generatedPassword)
      setGeneratedForEmail(item.email)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'UNKNOWN_ERROR')
    }
  }

  async function deactivate(item: OrdersV2PersonnelDirectoryItem) {
    setError(null)
    try {
      await config.operations.deactivate(item.id)
      await loadItems()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'UNKNOWN_ERROR')
    }
  }

  return (
    <section data-testid={config.pageTestId} className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">{t(config.titleKey)}</h1>
          <div className="mt-1 text-sm text-muted">
            {t('ordersV2.personnel.activeCount')}{' '}
            <span data-testid={`${config.baseTestId}-active-count`} className="font-medium text-ink">
              {activeCount}
            </span>
          </div>
        </div>
        <Button type="button" testId={`${config.baseTestId}-add`} onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          {t(config.addKey)}
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-surface border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(['active', 'inactive', 'all'] as const).map((status) => (
            <Button
              key={status}
              type="button"
              size="sm"
              variant={filterStatus === status ? 'primary' : 'secondary'}
              testId={`${config.baseTestId}-filter-${status}`}
              onClick={() => setFilterStatus(status)}
            >
              {t(`ordersV2.personnel.filters.${status}`)}
            </Button>
          ))}
        </div>
        <div className="sm:min-w-[280px]">
          <Input
            id={`${config.baseTestId}-search`}
            testId={`${config.baseTestId}-search`}
            label={t('ordersV2.personnel.search')}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>
      </div>

      {generatedPassword ? (
        <OrdersV2GeneratedPasswordPanel generatedPassword={generatedPassword} generatedFor={generatedForEmail} />
      ) : null}

      {error ? (
        <div
          data-testid={`${config.baseTestId}-error`}
          role="alert"
          className="rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
        >
          {error}
        </div>
      ) : null}

      <div className="overflow-auto rounded-surface border border-border bg-surface">
        <table data-testid={`${config.baseTestId}-table`} className="min-w-full text-left text-sm">
          <thead className="bg-surface2 text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{t(config.tablePersonKey)}</th>
              <th className="px-4 py-3 font-medium">{t('ordersV2.personnel.table.phone')}</th>
              <th className="px-4 py-3 font-medium">{t('ordersV2.personnel.table.email')}</th>
              <th className="px-4 py-3 font-medium">{t('ordersV2.personnel.table.status')}</th>
              <th className="px-4 py-3 font-medium">{t('ordersV2.personnel.table.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((item) => (
              <tr key={item.id} data-testid={`${config.baseTestId}-row-${item.email}`} className="border-t border-border">
                <td className="px-4 py-3 font-medium text-ink">{item.firstName} {item.lastName}</td>
                <td className="px-4 py-3 text-ink">{item.phone}</td>
                <td className="px-4 py-3 text-ink">{item.email}</td>
                <td className="px-4 py-3">
                  <Badge tone={item.isActive ? 'success' : 'muted'} size="sm">
                    {item.isActive ? t('ordersV2.personnel.status.active') : t('ordersV2.personnel.status.inactive')}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      testId={`${config.baseTestId}-edit-${item.email}`}
                      onClick={() => openEdit(item)}
                    >
                      <Edit2 className="mr-2 h-4 w-4" />
                      {t('ordersV2.personnel.actions.edit')}
                    </Button>
                    {item.isActive ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          testId={`${config.baseTestId}-reset-password-${item.email}`}
                          onClick={() => void resetPassword(item)}
                        >
                          <KeyRound className="mr-2 h-4 w-4" />
                          {t('ordersV2.personnel.actions.resetPassword')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          testId={`${config.baseTestId}-deactivate-${item.email}`}
                          onClick={() => void deactivate(item)}
                        >
                          <UserX className="mr-2 h-4 w-4" />
                          {t('ordersV2.personnel.actions.deactivate')}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {filteredItems.length === 0 ? (
              <tr className="border-t border-border">
                <td className="px-4 py-8 text-center text-muted" colSpan={5}>
                  {t(config.emptyKey)}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Sheet open={isFormOpen} onOpenChange={setIsFormOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editingId ? t('ordersV2.personnel.form.editTitle') : t(config.addKey)}</SheetTitle>
            <SheetDescription>{t('ordersV2.personnel.form.description')}</SheetDescription>
          </SheetHeader>
          <div className="mt-6 grid gap-3">
            {fieldErrors.length > 0 ? (
              <div
                data-testid={`${config.baseTestId}-validation`}
                role="alert"
                className="rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
              >
                {t('ordersV2.personnel.validation.required')}
              </div>
            ) : null}
            <Input
              id={`${config.baseTestId}-first-name`}
              testId={`${config.baseTestId}-first-name`}
              label={t('ordersV2.personnel.form.firstName')}
              value={form.firstName}
              onChange={(event) => setForm((prev) => ({ ...prev, firstName: event.target.value }))}
            />
            <Input
              id={`${config.baseTestId}-last-name`}
              testId={`${config.baseTestId}-last-name`}
              label={t('ordersV2.personnel.form.lastName')}
              value={form.lastName}
              onChange={(event) => setForm((prev) => ({ ...prev, lastName: event.target.value }))}
            />
            <Input
              id={`${config.baseTestId}-phone`}
              testId={`${config.baseTestId}-phone`}
              label={t('ordersV2.personnel.form.phone')}
              value={form.phone}
              onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
            />
            <Input
              id={`${config.baseTestId}-email`}
              testId={`${config.baseTestId}-email`}
              label={t('ordersV2.personnel.form.email')}
              value={form.email}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            />
          </div>
          <SheetFooter className="mt-6">
            <Button type="button" variant="secondary" onClick={() => setIsFormOpen(false)}>
              {t('ordersV2.personnel.form.cancel')}
            </Button>
            <Button type="button" testId={`${config.baseTestId}-submit`} onClick={() => void submit()}>
              {editingId ? t('ordersV2.personnel.form.save') : t('ordersV2.personnel.form.create')}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  )
}
