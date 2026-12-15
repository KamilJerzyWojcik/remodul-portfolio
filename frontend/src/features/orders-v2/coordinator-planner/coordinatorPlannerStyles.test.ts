import { badgeClass, plannerCardClass } from './coordinatorPlannerStyles'

describe('coordinatorPlannerStyles', () => {
  test('returns badge classes for planner badges', () => {
    expect(badgeClass('MissingDetails')).toContain('status-badge')
    expect(badgeClass('MissingDetails')).toContain('status-badge--missing-details')
    expect(badgeClass('MissingEstimate')).toContain('status-badge--missing-estimate')
    expect(badgeClass('ReadyToStartExecution')).toContain('status-badge--ready')
    expect(badgeClass('Invoices')).toContain('status-badge--invoices')
    expect(badgeClass('Complete')).toContain('status-badge--default')
  })

  test('returns card classes for planner badges', () => {
    expect(plannerCardClass('MissingDetails')).toContain('status-card')
    expect(plannerCardClass('MissingDetails')).toContain('status-card--missing-details')
    expect(plannerCardClass('MissingEstimate')).toContain('status-card--missing-estimate')
    expect(plannerCardClass('ReadyToStartExecution')).toContain('status-card--ready')
    expect(plannerCardClass('Invoices')).toContain('status-card--invoices')
    expect(plannerCardClass('Complete')).toContain('status-card--default')
  })
})
