import { render, screen } from '@testing-library/react'
import { Card } from './Card'

test('renders card with test id and base classes', () => {
  render(<Card testId="card-main">Body</Card>)

  const card = screen.getByTestId('card-main')
  expect(card).toBeInTheDocument()
  expect(card).toHaveTextContent('Body')
  expect(card.className).toContain('rounded-surface')
  expect(card.className).toContain('border-border')
})

test('merges custom classes', () => {
  render(
    <Card testId="card-custom" className="shadow-xl">
      Body
    </Card>,
  )

  expect(screen.getByTestId('card-custom').className).toContain('shadow-xl')
})

test('keeps pdf styling as a frontend-only wrapper concern', () => {
  render(
    <Card testId="card-pdf" isPdfMode>
      PDF body
    </Card>,
  )

  expect(screen.getByTestId('card-pdf').className).toContain('pdf-panel-soft')
})
