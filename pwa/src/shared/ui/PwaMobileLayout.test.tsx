import { render, screen } from '@testing-library/react'
import { Button } from '@remodul/ui-web'
import { describe, expect, test } from 'vitest'
import {
  PwaBottomActionBar,
  PwaPhotoStepLayout,
  PwaScreenScaffold,
  PwaStateCard,
  PwaWorkflowStepLayout,
} from './PwaMobileLayout'

describe('PwaMobileLayout', () => {
  test('renders a mobile screen scaffold with safe bottom padding', () => {
    render(
      <PwaScreenScaffold testId="screen">
        <p>Content</p>
      </PwaScreenScaffold>,
    )

    expect(screen.getByTestId('screen')).toHaveTextContent('Content')
    expect(screen.getByTestId('screen').className).toContain('env(safe-area-inset-bottom)')
  })

  test('renders a camera scaffold from the shared photo layout', () => {
    render(
      <PwaPhotoStepLayout
        testId="camera-photo"
        tone="camera"
        title="Photo"
        primaryAction={<Button>Capture</Button>}
      >
        <p>Camera body</p>
      </PwaPhotoStepLayout>,
    )

    expect(screen.getByTestId('camera-photo')).toHaveTextContent('Camera body')
    expect(screen.getByTestId('camera-photo').className).toContain('bg-[#05070b]')
    expect(screen.getByTestId('camera-photo').className).toContain('text-white')
  })

  test('renders a state card with one recovery action', () => {
    render(
      <PwaStateCard
        testId="state-card"
        tone="warning"
        title="Offline"
        body="Keep working."
        action={<Button>Retry</Button>}
      />,
    )

    expect(screen.getByTestId('state-card')).toHaveTextContent('Offline')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  test('keeps workflow and photo actions in the shared bottom bar', () => {
    render(
      <>
        <PwaBottomActionBar testId="bar">
          <Button>Primary</Button>
        </PwaBottomActionBar>
        <PwaWorkflowStepLayout
          testId="workflow"
          title="Step"
          primaryAction={<Button>Confirm</Button>}
          secondaryAction={<Button variant="secondary">Cancel</Button>}
        />
        <PwaPhotoStepLayout
          testId="photo"
          title="Photo"
          primaryAction={<Button>Save</Button>}
          cancelAction={<Button variant="secondary">Cancel photo</Button>}
        >
          <img alt="Preview" src="blob:preview" />
        </PwaPhotoStepLayout>
      </>,
    )

    expect(screen.getByTestId('bar')).toHaveTextContent('Primary')
    expect(screen.getByTestId('workflow')).toHaveTextContent('Step')
    expect(screen.getByTestId('photo')).toHaveTextContent('Cancel photo')
    expect(screen.getByAltText('Preview')).toBeInTheDocument()
  })
})
