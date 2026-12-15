import { useParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { Card } from '../../shared/ui/Card'
import { useAuth } from '../auth/AuthProvider'
import { ContractActionBar } from './ContractActionBar'
import { ContractHistoryPanel } from './ContractHistoryPanel'
import { ContractPageHeader } from './ContractPageHeader'
import { ContractRenegotiationModal } from './ContractRenegotiationModal'
import { ContractSummaryPanel } from './ContractSummaryPanel'
import { useContractPageModel } from './useContractPageModel'

export function ContractPage() {
  const { session } = useAuth()
  const { language, t } = useI18n()
  const { contractId } = useParams()

  const {
    backToContractListPath,
    contract,
    actionError,
    busy,
    showAllHistory,
    showRenegotiateModal,
    templateDayOfWeekInput,
    arrivalFromInput,
    arrivalToInput,
    leadTimeDaysInput,
    canAccept,
    canClose,
    canRejectRenegotiation,
    primaryAction,
    templateValue,
    pendingValue,
    pendingLabel,
    pendingText,
    contractListBreadcrumbLabel,
    contractNumber,
    groupedHistory,
    visibleHistory,
    hiddenHistoryCount,
    isTemplateRenegotiated,
    isArrivalRenegotiated,
    isLeadTimeRenegotiated,
    setShowAllHistory,
    setTemplateDayOfWeekInput,
    setArrivalFromInput,
    setArrivalToInput,
    setLeadTimeDaysInput,
    handlePrimaryAction,
    openCounterProposal,
    rejectRenegotiation,
    closeContract,
    submitRenegotiation,
    closeRenegotiationModal,
  } = useContractPageModel({
    contractId,
  role: session?.role,
    sessionRole: session?.role,
    t,
  })

  if (!contractId) {
    return (
      <Card testId="contract-page">
        <div data-testid="contract-error" role="alert" className="text-sm text-red-500">
          {t('contract.errors.missingId')}
        </div>
      </Card>
    )
  }

  return (
    <Card testId="contract-page">
      <ContractPageHeader
        t={t}
        contractNumber={contractNumber}
        contractListBreadcrumbLabel={contractListBreadcrumbLabel}
        backToContractListPath={backToContractListPath}
      />

      <ContractActionBar
        t={t}
        busy={busy}
        primaryAction={primaryAction}
        canAccept={canAccept}
        canRejectRenegotiation={canRejectRenegotiation}
        onPrimaryAction={handlePrimaryAction}
        onCounterProposal={openCounterProposal}
        onRejectRenegotiation={rejectRenegotiation}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <ContractSummaryPanel
            t={t}
            contract={contract}
            pendingLabel={pendingLabel}
            pendingValue={pendingValue}
            pendingText={pendingText}
            templateValue={templateValue}
            isTemplateRenegotiated={isTemplateRenegotiated}
            isArrivalRenegotiated={isArrivalRenegotiated}
            isLeadTimeRenegotiated={isLeadTimeRenegotiated}
            actionError={actionError}
            canClose={canClose}
            busy={busy}
            onCloseContract={closeContract}
          />
        </div>

        <ContractHistoryPanel
          t={t}
          language={language}
          visibleHistory={visibleHistory}
          groupedHistoryCount={groupedHistory.length}
          hiddenHistoryCount={hiddenHistoryCount}
          showAllHistory={showAllHistory}
          onToggleShowAll={() => setShowAllHistory((value) => !value)}
        />
      </div>

      <ContractRenegotiationModal
        t={t}
        open={showRenegotiateModal}
        contract={contract}
        busy={busy}
        templateDayOfWeekInput={templateDayOfWeekInput}
        arrivalFromInput={arrivalFromInput}
        arrivalToInput={arrivalToInput}
        leadTimeDaysInput={leadTimeDaysInput}
        setTemplateDayOfWeekInput={setTemplateDayOfWeekInput}
        setArrivalFromInput={setArrivalFromInput}
        setArrivalToInput={setArrivalToInput}
        setLeadTimeDaysInput={setLeadTimeDaysInput}
        onClose={closeRenegotiationModal}
        onSubmit={submitRenegotiation}
      />
    </Card>
  )
}
