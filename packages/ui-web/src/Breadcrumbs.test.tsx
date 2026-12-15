import { render, screen } from '@testing-library/react'
import { Breadcrumbs } from './Breadcrumbs'

test('renders shared breadcrumbs without router using href links', () => {
  render(
    <Breadcrumbs
      testId="shared-breadcrumbs"
      items={[
        { label: 'Dashboard', href: '/dashboard', testId: 'shared-breadcrumb-link' },
        { label: 'Details', testId: 'shared-breadcrumb-current' },
      ]}
    />,
  )

  expect(screen.getByTestId('shared-breadcrumbs')).toBeInTheDocument()
  expect(screen.getByTestId('shared-breadcrumb-link')).toHaveAttribute('href', '/dashboard')
  expect(screen.getByTestId('shared-breadcrumb-current')).toHaveAttribute('aria-current', 'page')
})

test('delegates link rendering when renderLink adapter is provided', () => {
  render(
    <Breadcrumbs
      items={[
        { label: 'Orders', href: '/orders', testId: 'adapter-link' },
        { label: 'Order 1' },
      ]}
      renderLink={(item, children) => (
        <button type="button" data-testid={`${item.testId}-adapter`}>
          {children}
        </button>
      )}
    />,
  )

  expect(screen.getByTestId('adapter-link-adapter')).toHaveTextContent('Orders')
})
