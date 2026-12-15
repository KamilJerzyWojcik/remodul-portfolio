import { render, screen } from '@testing-library/react'
import { Alert, Callout } from '@remodul/ui-web'

test('renders shared callout with warning tone styles', () => {
  render(
    <Callout testId="shared-warning-alert" tone="warning">
      Missing data
    </Callout>,
  )

  const alert = screen.getByTestId('shared-warning-alert')
  expect(alert.className).toContain('tone-warning')
  expect(alert.className).toContain('tone-alert')
})

test('keeps Alert as a compatibility alias for Callout', () => {
  render(
    <Alert testId="shared-brand-alert" tone="brand">
      Brand info
    </Alert>,
  )

  const alert = screen.getByTestId('shared-brand-alert')
  expect(alert.className).toContain('tone-brand')
  expect(alert.className).toContain('tone-alert')
})

test('does not announce live region semantics by default', () => {
  render(
    <Callout testId="shared-neutral-callout" tone="info">
      Passive info
    </Callout>,
  )

  const callout = screen.getByTestId('shared-neutral-callout')
  expect(callout).not.toHaveAttribute('role')
})

test('supports explicit alert semantics when a screen really needs it', () => {
  render(
    <Callout testId="shared-alert-callout" tone="danger" role="alert">
      Blocking problem
    </Callout>,
  )

  expect(screen.getByTestId('shared-alert-callout')).toHaveAttribute('role', 'alert')
})

test('supports explicit status semantics when a screen really needs it', () => {
  render(
    <Callout testId="shared-status-callout" tone="success" role="status">
      Saved
    </Callout>,
  )

  expect(screen.getByTestId('shared-status-callout')).toHaveAttribute('role', 'status')
})
