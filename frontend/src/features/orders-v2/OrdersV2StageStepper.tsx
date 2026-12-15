import type { OrdersV2FormStage } from './ordersV2Api'
import { buildOrdersV2Stepper } from './detailsPresentation'

function stageToTestId(stage: OrdersV2FormStage): string {
  switch (stage) {
    case 'Inicjalizacja':
      return 'initialization'
    case 'ZbieranieInformacji':
      return 'data-collection'
    case 'WRealizacji':
      return 'execution'
    case 'WystawianieFaktury':
      return 'invoice'
  }
}

export function OrdersV2StageStepper({
  currentStage,
  labels,
}: {
  currentStage: OrdersV2FormStage
  labels: Record<OrdersV2FormStage, string>
}) {
  const steps = buildOrdersV2Stepper(currentStage)

  return (
    <section data-testid="orders-v2-stage-stepper" className="rounded-surface border border-border bg-surface2 p-4">
      <ol className="grid gap-2 md:grid-cols-4">
        {steps.map((step) => (
          <li
            key={step.stage}
            data-testid={`orders-v2-stage-step-${stageToTestId(step.stage)}`}
            data-state={step.state}
            className={[
              'rounded-control border px-3 py-2 text-sm',
              step.state === 'current'
                ? 'border-primary bg-primary/10 text-ink'
                : step.state === 'completed'
                  ? 'border-border bg-surface text-ink'
                  : 'border-border bg-surface text-muted',
            ].join(' ')}
          >
            {labels[step.stage]}
          </li>
        ))}
      </ol>
    </section>
  )
}
