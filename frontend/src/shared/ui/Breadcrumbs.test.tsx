import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Breadcrumbs } from './Breadcrumbs'

function RouteLocation() {
  const location = useLocation()
  return <div data-testid="route-location">{`${location.pathname}${location.hash}`}</div>
}

test('renderuje link do listy i biezacy element', () => {
  render(
    <MemoryRouter initialEntries={['/client/contracts/contract-1']}>
      <Breadcrumbs
        testId="breadcrumbs"
        items={[
          { label: 'Lista', to: '/client/partnerships', testId: 'breadcrumbs-list' },
          { label: 'Kontrakt', testId: 'breadcrumbs-current' },
        ]}
      />
    </MemoryRouter>,
  )

  expect(screen.getByTestId('breadcrumbs')).toBeInTheDocument()
  expect(screen.getByTestId('breadcrumbs-list')).toHaveAttribute('href', '/client/partnerships')
  expect(screen.getByTestId('breadcrumbs-current')).toHaveAttribute('aria-current', 'page')
})

test('klikniecie breadcrumb linku nawiguje do listy', () => {
  render(
    <MemoryRouter initialEntries={['/client/contracts/contract-1']}>
      <RouteLocation />
      <Routes>
        <Route
          path="/client/contracts/:contractId"
          element={
            <Breadcrumbs
              items={[
                { label: 'Lista', to: '/client/partnerships', testId: 'breadcrumbs-list' },
                { label: 'Kontrakt', testId: 'breadcrumbs-current' },
              ]}
            />
          }
        />
        <Route path="/client/partnerships" element={<div data-testid="partnerships-route" />} />
      </Routes>
    </MemoryRouter>,
  )

  fireEvent.click(screen.getByTestId('breadcrumbs-list'))
  expect(screen.getByTestId('route-location')).toHaveTextContent('/client/partnerships')
})

test('frontend wrapper keeps legacy to contract for router navigation', () => {
  render(
    <MemoryRouter initialEntries={['/orders/1']}>
      <RouteLocation />
      <Routes>
        <Route
          path="/orders/:orderId"
          element={
            <Breadcrumbs
              items={[
                { label: 'Orders', to: '/orders', testId: 'orders-link' },
                { label: 'Order 1', testId: 'order-current' },
              ]}
            />
          }
        />
        <Route path="/orders" element={<div data-testid="orders-route" />} />
      </Routes>
    </MemoryRouter>,
  )

  fireEvent.click(screen.getByTestId('orders-link'))
  expect(screen.getByTestId('route-location')).toHaveTextContent('/orders')
})
