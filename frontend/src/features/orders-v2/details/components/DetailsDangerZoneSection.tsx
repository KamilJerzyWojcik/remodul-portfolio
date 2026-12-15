import { Button } from '../../../../shared/ui/Button'

export type DetailsDangerZoneVm = {
  title: string
  description: string
  isCancelDisabled: boolean
}

export type DetailsDangerZoneActionsVm = {
  cancelOrder: () => void
}

export function DetailsDangerZoneSection({
  vm,
  actionsVm,
  t,
}: {
  vm: DetailsDangerZoneVm
  actionsVm: DetailsDangerZoneActionsVm
  t: (key: string) => string
}) {
  return (
    <section
      data-testid="orders-v2-danger-zone"
      className="rounded-surface border border-red-400/30 bg-red-500/5 px-4 py-3 dark:border-red-500/25 dark:bg-red-500/10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-sm font-semibold text-red-700 dark:text-red-300">{t(vm.title)}</h2>
          <p className="mt-1 text-xs text-red-700/90 dark:text-red-300/80">{t(vm.description)}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          testId="orders-v2-danger-cancel-order"
          disabled={vm.isCancelDisabled}
          onClick={actionsVm.cancelOrder}
          className="border-red-400/40 text-red-700 hover:bg-red-500/10 dark:border-red-500/35 dark:text-red-300 dark:hover:bg-red-500/15"
        >
          {t('ordersV2.actions.cancelOrder')}
        </Button>
      </div>
    </section>
  )
}
