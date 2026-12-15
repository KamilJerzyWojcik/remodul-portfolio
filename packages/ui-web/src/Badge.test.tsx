import { render, screen } from '@testing-library/react'
import { Badge } from '@remodul/ui-web'

test('renders shared danger badge with semantic danger classes', () => {
  render(
    <Badge testId="shared-danger-badge" variant="danger">
      Error
    </Badge>,
  )

  const badge = screen.getByTestId('shared-danger-badge')
  expect(badge.className).toContain('border-danger-border')
  expect(badge.className).toContain('bg-danger-surface')
  expect(badge.className).toContain('text-danger-ink')
})

test('renders shared info badge with semantic info classes', () => {
  render(
    <Badge testId="shared-info-badge" variant="info">
      Info
    </Badge>,
  )

  const badge = screen.getByTestId('shared-info-badge')
  expect(badge.className).toContain('border-info-border')
  expect(badge.className).toContain('bg-info-surface')
  expect(badge.className).toContain('text-info-ink')
})

test('renders shared warning badge using tone prop instead of feature-owned tone classes', () => {
  render(
    <Badge testId="shared-warning-tone-badge" tone="warning">
      Warning
    </Badge>,
  )

  const badge = screen.getByTestId('shared-warning-tone-badge')
  expect(badge.className).toContain('tone-warning')
  expect(badge.className).toContain('tone-badge')
})

test('ignores variant styling when tone contract is used is not allowed', () => {
  render(
    // @ts-expect-error Badge contract forbids using tone and variant together.
    <Badge testId="shared-invalid-badge" tone="warning" variant="danger">
      Invalid
    </Badge>,
  )

  const badge = screen.getByTestId('shared-invalid-badge')
  expect(badge.getAttribute('data-contract-error')).toBe('tone-and-variant')
  expect(badge.className).toContain('tone-warning')
  expect(badge.className).toContain('tone-badge')
})
