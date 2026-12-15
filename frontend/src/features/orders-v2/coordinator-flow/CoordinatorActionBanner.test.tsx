import { render, screen } from '@testing-library/react'
import { createRef, useEffect } from 'react'
import { describe, expect, test } from 'vitest'
import { CoordinatorActionBanner } from './CoordinatorActionBanner'

function t(key: string) {
  return key
}

// Helper that primes a panel ref so the banner can find a CTA to focus.
function PanelHarness({ activeStepId, children }: { activeStepId: 'estimate' | 'waitingForSpecialistData' | 'completed'; children: React.ReactNode }) {
  const ref = createRef<HTMLDivElement>()
  // The ref must be populated before the banner's effect runs; rendering
  // the panel above the banner in the same commit guarantees that.
  useEffect(() => {
    // noop — render-only harness.
  }, [])
  return (
    <>
      <div ref={ref} data-testid="active-panel">{children}</div>
      <CoordinatorActionBanner activeStepId={activeStepId} panelRef={ref} t={t} />
    </>
  )
}

describe('CoordinatorActionBanner', () => {
  test('shows YOUR MOVE eyebrow for actionable steps', () => {
    render(
      <PanelHarness activeStepId="estimate">
        <button data-testid="coordinator-flow-estimate-save">Save</button>
      </PanelHarness>,
    )

    const banner = screen.getByTestId('coordinator-flow-action-banner')
    expect(banner).toHaveTextContent('ordersV2.coordinatorFlow.actionBanner.eyebrow')
    expect(banner).toHaveTextContent('ordersV2.coordinatorFlow.actionBanner.estimate')
  })

  test('hides for non-actionable waitingForSpecialistData', () => {
    render(
      <PanelHarness activeStepId="waitingForSpecialistData">
        <button data-testid="coordinator-flow-foo">Foo</button>
      </PanelHarness>,
    )

    expect(screen.queryByTestId('coordinator-flow-action-banner')).not.toBeInTheDocument()
  })

  test('hides for completed step', () => {
    render(
      <PanelHarness activeStepId="completed">
        <a data-testid="coordinator-flow-overview">Overview</a>
      </PanelHarness>,
    )

    expect(screen.queryByTestId('coordinator-flow-action-banner')).not.toBeInTheDocument()
  })

  test('focuses first coordinator-flow CTA inside the panel when the step changes', () => {
    render(
      <PanelHarness activeStepId="estimate">
        <button data-testid="coordinator-flow-estimate-save">Save</button>
        <button data-testid="coordinator-flow-estimate-cancel">Cancel</button>
      </PanelHarness>,
    )

    expect(document.activeElement).toBe(screen.getByTestId('coordinator-flow-estimate-save'))
  })

  test('motion-reduce transition class is wired on the banner', () => {
    render(
      <PanelHarness activeStepId="estimate">
        <button data-testid="coordinator-flow-estimate-save">Save</button>
      </PanelHarness>,
    )

    expect(screen.getByTestId('coordinator-flow-action-banner').className).toContain('motion-reduce:transition-none')
  })
})
