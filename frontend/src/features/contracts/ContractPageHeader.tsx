import { Breadcrumbs } from '../../shared/ui/Breadcrumbs'

type ContractPageHeaderProps = {
  t: (key: string) => string
  contractNumber: string | null
  contractListBreadcrumbLabel: string
  backToContractListPath: string
}

export function ContractPageHeader({
  t,
  contractNumber,
  contractListBreadcrumbLabel,
  backToContractListPath,
}: ContractPageHeaderProps) {
  return (
    <>
      <div className="text-sm text-muted">{t('contract.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('contract.title')}</h1>
      {contractNumber ? (
        <div
          data-testid="contract-number"
          className="mt-1 inline-flex items-center rounded-control border border-border bg-surface2 px-3 py-1 text-xs font-semibold text-muted"
        >
          {contractNumber}
        </div>
      ) : null}

      <Breadcrumbs
        testId="contract-breadcrumbs"
        items={[
          { label: contractListBreadcrumbLabel, to: backToContractListPath, testId: 'contract-breadcrumb-list' },
          { label: t('contract.title'), testId: 'contract-breadcrumb-current' },
        ]}
      />
    </>
  )
}
