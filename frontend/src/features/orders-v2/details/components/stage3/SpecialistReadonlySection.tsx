import type { InvoiceChecklistItem } from '../../../detailsPresentation'
import { Button } from '../../../../../shared/ui/Button'
import { ChecklistPanel } from '../common/ChecklistPanel'

export type SpecialistReadonlySectionVm = {
  title: string
  isInvoiceStage: boolean
  workDocumentationStoredPath: string
  workDocumentationFileName: string
  invoiceIssued: string
  checklist: InvoiceChecklistItem[]
}

export type SpecialistReadonlySectionActionsVm = {
  downloadWorkDocumentation: () => void
}

export function SpecialistReadonlySection({
  vm,
  actionsVm,
  t,
}: {
  vm: SpecialistReadonlySectionVm
  actionsVm: SpecialistReadonlySectionActionsVm
  t: (key: string) => string
}) {
  return (
    <section
      data-testid="orders-v2-stage3-panel-specialist-readonly"
      className="rounded-surface border border-border bg-surface2 p-4"
    >
      <h2 className="text-base font-semibold text-ink">{vm.title}</h2>
      <dl className="mt-3 grid gap-2 text-sm text-ink">
        <div className="grid grid-cols-[220px_1fr] gap-2">
          <dt>{t('ordersV2.settlement.workDocumentationPdf')}</dt>
          <dd>
            {vm.workDocumentationStoredPath ? (
              <div className="flex min-w-0 items-center gap-2">
                <span
                  data-testid="orders-v2-specialist-stage3-work-documentation-name"
                  title={vm.workDocumentationFileName || '-'}
                  className="max-w-[260px] truncate"
                >
                  {vm.workDocumentationFileName || '-'}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  testId="orders-v2-specialist-stage3-work-documentation-download"
                  onClick={actionsVm.downloadWorkDocumentation}
                >
                  Pobierz
                </Button>
              </div>
            ) : '-'}
          </dd>
        </div>
        {vm.isInvoiceStage ? (
          <div className="grid grid-cols-[220px_1fr] gap-2">
            <dt>{t('ordersV2.details.stage3.invoiceIssued')}</dt>
            <dd data-testid="orders-v2-specialist-stage3-invoice-issued">{vm.invoiceIssued || '-'}</dd>
          </div>
        ) : null}
      </dl>

      <ChecklistPanel
        testId="orders-v2-specialist-stage3-checklist"
        title={t('ordersV2.details.stage3.invoiceChecklistTitle')}
        items={vm.checklist}
      />
    </section>
  )
}
