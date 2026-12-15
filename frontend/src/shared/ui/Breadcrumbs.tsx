import { Breadcrumbs as SharedBreadcrumbs } from '@remodul/ui-web'
import type { BreadcrumbItem as SharedBreadcrumbItem } from '@remodul/ui-web'
import { Link } from 'react-router-dom'

export type BreadcrumbItem = {
  label: string
  to?: string
  testId?: string
}

type BreadcrumbsProps = {
  items: BreadcrumbItem[]
  testId?: string
}

const linkClassName = 'inline-flex items-center rounded-control px-2 py-1 text-ink transition hover:bg-surface2'

function toSharedItem(item: BreadcrumbItem): SharedBreadcrumbItem {
  return {
    label: item.label,
    href: item.to,
    testId: item.testId,
  }
}

export function Breadcrumbs({ items, testId }: BreadcrumbsProps) {
  return (
    <SharedBreadcrumbs
      items={items.map(toSharedItem)}
      testId={testId}
      renderLink={(item, children) => (
        <Link to={item.href ?? '#'} data-testid={item.testId} className={linkClassName}>
          {children}
        </Link>
      )}
    />
  )
}
