import type { ReactNode } from 'react'

export type BreadcrumbItem = {
  label: string
  href?: string
  testId?: string
}

export type BreadcrumbsProps = {
  items: BreadcrumbItem[]
  testId?: string
  renderLink?: (item: BreadcrumbItem, children: ReactNode) => ReactNode
}

const linkClassName = 'inline-flex items-center rounded-control px-2 py-1 text-ink transition hover:bg-surface2'

export function Breadcrumbs({ items, testId, renderLink }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumbs" data-testid={testId} className="mt-4">
      <ol className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {items.map((item, index) => {
          const isLast = index === items.length - 1

          return (
            <li key={`${item.label}-${index}`} className="inline-flex items-center gap-2">
              {!isLast && item.href ? (
                renderLink ? (
                  renderLink(item, item.label)
                ) : (
                  <a href={item.href} data-testid={item.testId} className={linkClassName}>
                    {item.label}
                  </a>
                )
              ) : (
                <span
                  data-testid={item.testId}
                  aria-current={isLast ? 'page' : undefined}
                  className={isLast ? 'font-medium text-ink' : 'text-ink'}
                >
                  {item.label}
                </span>
              )}
              {!isLast ? <span aria-hidden="true">/</span> : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
