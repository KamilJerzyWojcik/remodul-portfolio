import { AlertTriangle, CheckCircle2, CircleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Callout } from '../../../shared/ui/Callout'
import type { OrdersV2CoordinatorForemanDuringSnapshot } from '../ordersV2Api'
import { isCoordinatorCroActionRequired } from './coordinatorCroCompletionModel'

type Translator = (key: string) => string

export function CoordinatorCroCompletionCallout({
  during,
  href,
  t,
}: {
  during: OrdersV2CoordinatorForemanDuringSnapshot
  href: string
  t: Translator
}) {
  if (!isCoordinatorCroActionRequired(during)) return null

  const checks = [
    {
      id: 'quantity',
      testId: 'coordinator-flow-cro-check-quantity',
      labelKey: 'ordersV2.coordinatorFlow.workDocumentation.croCallout.checklist.quantity',
      complete: Boolean(during.croQuantityPresent ?? during.croQuantityKg?.trim()),
    },
    {
      id: 'nameplate',
      testId: 'coordinator-flow-cro-check-nameplate',
      labelKey: 'ordersV2.coordinatorFlow.workDocumentation.croCallout.checklist.nameplate',
      complete: Boolean(during.croNameplatePhotoPresent),
    },
    {
      id: 'scale',
      testId: 'coordinator-flow-cro-check-scale',
      labelKey: 'ordersV2.coordinatorFlow.workDocumentation.croCallout.checklist.scale',
      complete: Boolean(during.croScaleWithCylinderPhotoPresent),
    },
  ]

  return (
    <Callout tone="warning" role="status" testId="coordinator-flow-cro-action-callout" className="max-w-3xl">
      <div className="grid gap-3">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="grid gap-1">
            <h3 className="text-sm font-semibold">
              {t('ordersV2.coordinatorFlow.workDocumentation.croCallout.title')}
            </h3>
            <p className="text-sm">
              {t('ordersV2.coordinatorFlow.workDocumentation.croCallout.body')}
            </p>
          </div>
        </div>
        <ul className="grid gap-1 text-sm">
          {checks.map((item) => (
            <li key={item.id} data-testid={item.testId} className="flex items-center gap-2">
              {item.complete ? (
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              ) : (
                <CircleAlert className="h-4 w-4 text-warning" aria-hidden="true" />
              )}
              <span className="font-medium">{t(item.labelKey)}</span>
              <span className="text-muted">
                {t(
                  item.complete
                    ? 'ordersV2.coordinatorFlow.workDocumentation.croCallout.complete'
                    : 'ordersV2.coordinatorFlow.workDocumentation.croCallout.missing',
                )}
              </span>
            </li>
          ))}
        </ul>
        <Link
          to={href}
          data-testid="coordinator-flow-cro-action-link"
          className="inline-flex min-h-10 w-fit items-center justify-center rounded-surface border border-warning/40 bg-warning/10 px-4 py-2 text-sm font-semibold text-ink transition hover:bg-warning/15"
        >
          {t('ordersV2.coordinatorFlow.workDocumentation.croCallout.open')}
        </Link>
      </div>
    </Callout>
  )
}
