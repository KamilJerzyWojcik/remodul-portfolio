import { checklistLabel, checklistTestId } from '../../model/detailsSelectors'
import type { ChecklistVmItem } from '../../types'

export function ChecklistPanel({
  title,
  items,
  testId,
}: {
  title: string
  items: ChecklistVmItem[]
  testId: string
}) {
  return (
    <div data-testid={testId} className="mt-4 rounded-control border border-border bg-surface px-3 py-3 text-sm text-ink">
      <div className="font-medium">{title}</div>
      <ul className="mt-2 space-y-1 text-muted">
        {items.map((item) => (
          <li key={item.key} data-testid={checklistTestId(testId, item.key)}>
            {item.complete ? '✅' : '⬜'} {checklistLabel(item.key)}
          </li>
        ))}
      </ul>
    </div>
  )
}
