import { Button } from '../../shared/ui/Button'

type ContractPrimaryAction = 'send' | 'accept' | 'renegotiate'

type ContractActionBarProps = {
  t: (key: string) => string
  busy: boolean
  primaryAction: ContractPrimaryAction | null
  canAccept: boolean
  canRejectRenegotiation: boolean
  onPrimaryAction: () => void
  onCounterProposal: () => void
  onRejectRenegotiation: () => void
}

function primaryActionLabelKey(action: ContractPrimaryAction): string {
  if (action === 'send') return 'contract.actions.send'
  if (action === 'accept') return 'contract.actions.accept'
  return 'contract.actions.renegotiate'
}

export function ContractActionBar({
  t,
  busy,
  primaryAction,
  canAccept,
  canRejectRenegotiation,
  onPrimaryAction,
  onCounterProposal,
  onRejectRenegotiation,
}: ContractActionBarProps) {
  return (
    <div data-testid="contract-top-actions" className="mt-4 flex flex-wrap items-center justify-end gap-2">
      {primaryAction ? (
        <Button
          type="button"
          testId="contract-primary-action"
          disabled={busy}
          onClick={onPrimaryAction}
        >
          {t(primaryActionLabelKey(primaryAction))}
        </Button>
      ) : null}

      {canAccept ? (
        <Button
          type="button"
          testId="contract-counter-proposal"
          disabled={busy}
          onClick={onCounterProposal}
        >
          {t('contract.actions.counterProposal')}
        </Button>
      ) : null}

      {canRejectRenegotiation ? (
        <Button
          type="button"
          variant="secondary"
          testId="contract-reject-renegotiation"
          disabled={busy}
          onClick={onRejectRenegotiation}
        >
          {t('contract.actions.rejectRenegotiation')}
        </Button>
      ) : null}
    </div>
  )
}
