import { render, screen } from '@testing-library/react'
import { Badge } from './Badge'

test('renders the default frontend wrapper using shared badge styling', () => {
  render(
    <Badge testId="badge-default" variant="brand">
      Active
    </Badge>,
  )

  const badge = screen.getByTestId('badge-default')
  expect(badge).toBeInTheDocument()
  expect(badge).toHaveTextContent('Active')
  expect(badge.className).toContain('border-primary/30')
})

test('keeps pdf styling as a frontend-only wrapper concern', () => {
  render(
    <Badge testId="badge-pdf" variant="warning" isPdfMode>
      PDF warning
    </Badge>,
  )

  const badge = screen.getByTestId('badge-pdf')
  expect(badge).toHaveTextContent('PDF warning')
  expect(badge.className).toContain('pdf-tone-warning')
})

test('keeps accent tone distinct in pdf mode', () => {
  render(
    <Badge testId="badge-pdf-accent" tone="accent" isPdfMode>
      PDF accent
    </Badge>,
  )

  const badge = screen.getByTestId('badge-pdf-accent')
  expect(badge).toHaveTextContent('PDF accent')
  expect(badge.className).toContain('pdf-tone-accent')
})

test('marks invalid tone plus variant input in html mode and keeps tone priority', () => {
  render(
    // @ts-expect-error Frontend wrapper keeps the same runtime conflict marker as shared badge.
    <Badge testId="badge-invalid-html" tone="warning" variant="danger">
      Invalid html
    </Badge>,
  )

  const badge = screen.getByTestId('badge-invalid-html')
  expect(badge.getAttribute('data-contract-error')).toBe('tone-and-variant')
  expect(badge.className).toContain('tone-warning')
})

test('marks invalid tone plus variant input in pdf mode and keeps tone priority', () => {
  render(
    // @ts-expect-error Frontend wrapper keeps the same runtime conflict marker as shared badge.
    <Badge testId="badge-invalid-pdf" tone="accent" variant="warning" isPdfMode>
      Invalid pdf
    </Badge>,
  )

  const badge = screen.getByTestId('badge-invalid-pdf')
  expect(badge.getAttribute('data-contract-error')).toBe('tone-and-variant')
  expect(badge.className).toContain('pdf-tone-accent')
})
