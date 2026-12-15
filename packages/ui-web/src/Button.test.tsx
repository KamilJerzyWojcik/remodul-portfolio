import { render, screen } from '@testing-library/react'
import { Button } from '@remodul/ui-web'

test('renders shared primary button with stable brand classes', () => {
  render(<Button testId="shared-button">Save</Button>)

  const button = screen.getByTestId('shared-button')
  expect(button).toBeInTheDocument()
  expect(button).toHaveTextContent('Save')
  expect(button.className).toContain('bg-primary')
  expect(button.className).toContain('ui-focus-ring')
})

test('renders shared danger button with semantic danger class', () => {
  render(
    <Button testId="shared-danger-button" variant="danger">
      Delete
    </Button>,
  )

  expect(screen.getByTestId('shared-danger-button').className).toContain('bg-danger-accent')
})
