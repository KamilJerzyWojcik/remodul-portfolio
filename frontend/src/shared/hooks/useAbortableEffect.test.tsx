import { render } from '@testing-library/react'
import { useState } from 'react'
import { useAbortableEffect } from './useAbortableEffect'

function DeferredSetter({ onCommit }: { onCommit: (value: string) => void }) {
  const [value, setValue] = useState('idle')

  useAbortableEffect((signal) => {
    setTimeout(() => {
      if (signal.aborted) return
      setValue('done')
      onCommit('done')
    }, 50)
  }, [onCommit])

  return <div data-testid="abortable-state">{value}</div>
}

test('abortuje efekt przy odmontowaniu i nie commituje wyniku', () => {
  vi.useFakeTimers()
  const onCommit = vi.fn()
  const view = render(<DeferredSetter onCommit={onCommit} />)

  view.unmount()
  vi.advanceTimersByTime(60)

  expect(onCommit).not.toHaveBeenCalled()
  vi.useRealTimers()
})
