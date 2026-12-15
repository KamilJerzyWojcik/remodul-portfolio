import { render, screen } from '@testing-library/react'
import { StepCard, StepCardCompact } from './StepCard'

test('StepCard maps warn tone to shared callout styling', () => {
  render(
    <StepCard
      testId="step-card-warning"
      title="Warning"
      description="Check this"
      tone="warn"
    />,
  )

  const card = screen.getByTestId('step-card-warning')
  expect(card.className).toContain('tone-warning')
  expect(card.className).toContain('tone-alert')
})

test('StepCardCompact maps warn tone to shared badge styling', () => {
  render(
    <StepCardCompact
      testId="step-card-compact-warning"
      message="Waiting"
      tone="warn"
    />,
  )

  const badge = screen.getByTestId('step-card-compact-warning')
  expect(badge.className).toContain('tone-warning')
  expect(badge.className).toContain('tone-badge')
})
