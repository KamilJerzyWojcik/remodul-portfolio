import { Button } from '../../../../shared/ui/Button'
import { Card } from '../../../../shared/ui/Card'
import { buildWorkDocumentationPageVm } from '../work-documentationPageVm'

type WorkDocumentationPageViewModel = ReturnType<typeof buildWorkDocumentationPageVm>

type WorkDocumentationDecisionAction = {
  labelKey: string
  disabled: boolean
  loading: boolean
  onClick: () => void
  variant?: 'primary' | 'secondary'
}

export function WorkDocumentationDecisionPanel({
  hasCurrentGeneratedPdf,
  isApproving,
  isDownloadingGeneratedPdf,
  isGeneratingPdf,
  isWorkDocumentationActionBusy,
  onApproveWorkDocumentation,
  onDownloadCurrentPdf,
  onDownloadSealedPdf,
  onGeneratePdf,
  t,
  vm,
}: {
  vm: WorkDocumentationPageViewModel
  hasCurrentGeneratedPdf: boolean
  isGeneratingPdf: boolean
  isDownloadingGeneratedPdf: boolean
  isApproving: boolean
  isWorkDocumentationActionBusy: boolean
  onGeneratePdf: () => void
  onDownloadCurrentPdf: () => void
  onDownloadSealedPdf: () => void
  onApproveWorkDocumentation: () => void
  t: (key: string) => string
}) {
  const action = resolveWorkDocumentationDecisionAction({
    hasCurrentGeneratedPdf,
    isApproving,
    isDownloadingGeneratedPdf,
    isGeneratingPdf,
    isWorkDocumentationActionBusy,
    onApproveWorkDocumentation,
    onDownloadCurrentPdf,
    onDownloadSealedPdf,
    onGeneratePdf,
    vm,
  })

  return (
    <Card
      testId="orders-v2-work-documentation-decision-panel"
      className="border-border bg-surface p-4 shadow-sm xl:hidden"
    >
      <div className="grid gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold uppercase text-muted">
            {t('ordersV2.workDocumentation.decisionPanel.eyebrow')}
          </p>
          <h2 className="text-lg font-semibold text-ink">{t('ordersV2.workDocumentation.decisionPanel.title')}</h2>
        </div>

        <div className="grid min-w-0 gap-2 sm:grid-cols-3">
          <WorkDocumentationDecisionStatusTile
            label={t('ordersV2.workDocumentation.decisionPanel.pdfStatus')}
            value={t(`ordersV2.workDocumentation.generatedPdf.${vm.generatedPdfStatus}`)}
            tone={getDecisionPdfTone(vm.generatedPdfStatus)}
            testId="orders-v2-work-documentation-decision-pdf-status"
          />
          <WorkDocumentationDecisionStatusTile
            label={t('ordersV2.workDocumentation.decisionPanel.croStatus')}
            value={t(`ordersV2.workDocumentation.cro.status.${vm.croSection.status}`)}
            tone={getDecisionCroTone(vm)}
            testId="orders-v2-work-documentation-decision-cro-status"
          />
          <WorkDocumentationDecisionStatusTile
            label={t('ordersV2.workDocumentation.decisionPanel.approvalStatus')}
            value={t(`ordersV2.workDocumentation.coordinatorApproval.${vm.coordinatorApprovalState}`)}
            tone={getDecisionApprovalTone(vm.coordinatorApprovalState)}
            testId="orders-v2-work-documentation-decision-approval-status"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm text-muted">{t('ordersV2.workDocumentation.decisionPanel.primaryAction')}</p>
          <Button
            type="button"
            variant={action.variant}
            testId="orders-v2-work-documentation-decision-primary-action"
            disabled={action.disabled}
            loading={action.loading}
            onClick={action.onClick}
            className="w-full sm:w-auto"
          >
            {t(action.labelKey)}
          </Button>
        </div>
      </div>
    </Card>
  )
}

function WorkDocumentationDecisionStatusTile({
  label,
  testId,
  tone,
  value,
}: {
  label: string
  value: string
  tone: 'success' | 'info' | 'warning' | 'error' | 'muted'
  testId: string
}) {
  return (
    <div
      data-testid={testId}
      className={`min-w-0 rounded-surface border px-3 py-2 ${decisionToneClasses[tone]}`}
    >
      <div className="truncate text-xs font-semibold uppercase opacity-80">{label}</div>
      <div className="mt-1 break-words text-sm font-semibold">{value}</div>
    </div>
  )
}

const decisionToneClasses = {
  success: 'border-success/30 bg-success/10 text-success',
  info: 'border-primary/30 bg-primary/10 text-primary',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  error: 'border-error/30 bg-error/10 text-error',
  muted: 'border-border bg-surface2 text-muted',
} as const

function resolveWorkDocumentationDecisionAction({
  hasCurrentGeneratedPdf,
  isApproving,
  isDownloadingGeneratedPdf,
  isGeneratingPdf,
  isWorkDocumentationActionBusy,
  onApproveWorkDocumentation,
  onDownloadCurrentPdf,
  onDownloadSealedPdf,
  onGeneratePdf,
  vm,
}: {
  vm: WorkDocumentationPageViewModel
  hasCurrentGeneratedPdf: boolean
  isGeneratingPdf: boolean
  isDownloadingGeneratedPdf: boolean
  isApproving: boolean
  isWorkDocumentationActionBusy: boolean
  onGeneratePdf: () => void
  onDownloadCurrentPdf: () => void
  onDownloadSealedPdf: () => void
  onApproveWorkDocumentation: () => void
}): WorkDocumentationDecisionAction {
  if (vm.isSealed) {
    return {
      labelKey: 'ordersV2.workDocumentation.actions.downloadSealedPdf',
      disabled: isWorkDocumentationActionBusy,
      loading: false,
      onClick: onDownloadSealedPdf,
      variant: 'secondary',
    }
  }

  if (vm.canApprove) {
    return {
      labelKey: 'ordersV2.workDocumentation.actions.approve',
      disabled: isWorkDocumentationActionBusy,
      loading: isApproving,
      onClick: onApproveWorkDocumentation,
      variant: 'primary',
    }
  }

  if (hasCurrentGeneratedPdf) {
    return {
      labelKey: 'ordersV2.workDocumentation.actions.downloadCurrentPdf',
      disabled: isWorkDocumentationActionBusy,
      loading: isDownloadingGeneratedPdf,
      onClick: onDownloadCurrentPdf,
      variant: 'secondary',
    }
  }

  return {
    labelKey: 'ordersV2.workDocumentation.actions.generatePdf',
    disabled: isWorkDocumentationActionBusy,
    loading: isGeneratingPdf,
    onClick: onGeneratePdf,
    variant: 'primary',
  }
}

function getDecisionPdfTone(status: WorkDocumentationPageViewModel['generatedPdfStatus']) {
  if (status === 'current') {
    return 'success'
  }

  if (status === 'stale' || status === 'draft') {
    return 'warning'
  }

  return 'muted'
}

function getDecisionCroTone(vm: WorkDocumentationPageViewModel) {
  if (
    vm.croSection.status === 'not_required'
    || vm.croSection.status === 'measured'
    || vm.croSection.status === 'confirmed_by_coordinator'
  ) {
    return 'success'
  }

  if (vm.croSection.canCoordinatorComplete) {
    return 'warning'
  }

  if (vm.croSection.status === 'pending_measurement') {
    return 'info'
  }

  return 'muted'
}

function getDecisionApprovalTone(status: WorkDocumentationPageViewModel['coordinatorApprovalState']) {
  if (status === 'approved') {
    return 'success'
  }

  if (status === 'invalid') {
    return 'error'
  }

  return 'muted'
}
