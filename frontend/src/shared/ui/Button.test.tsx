import { render, screen } from '@testing-library/react'
import { Button } from './Button'

test('renders primary button by default', () => {
  render(<Button testId="button-primary">Save</Button>)

  const button = screen.getByTestId('button-primary')
  expect(button).toBeInTheDocument()
  expect(button).toHaveTextContent('Save')
  expect(button.className).toContain('bg-primary')
  expect(button.className).toContain('ui-focus-ring')
})

test('renders secondary and ghost variants', () => {
  const { rerender } = render(
    <Button testId="button-variant" variant="secondary">
      Secondary
    </Button>,
  )

  expect(screen.getByTestId('button-variant').className).toContain('border-border')

  rerender(
    <Button testId="button-variant" variant="ghost">
      Ghost
    </Button>,
  )

  expect(screen.getByTestId('button-variant').className).toContain('hover:bg-surface-2')
})
