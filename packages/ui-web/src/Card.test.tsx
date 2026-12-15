import { render, screen } from '@testing-library/react'
import { Card } from '@remodul/ui-web'

test('renders shared card with info tone through component props', () => {
  render(
    <Card testId="shared-info-card" tone="info">
      Content
    </Card>,
  )

  const card = screen.getByTestId('shared-info-card')
  expect(card.className).toContain('tone-info')
  expect(card.className).toContain('tone-card')
})
