import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { Button } from '../../../../shared/ui/Button'

const BACK_TO_TOP_SCROLL_THRESHOLD = 480

export function WorkDocumentationBackToTopButton({
  label,
  testId = 'orders-v2-work-documentation-back-to-top',
}: {
  label: string
  testId?: string
}) {
  const [isVisible, setIsVisible] = useState(() => isPastBackToTopThreshold())

  useEffect(() => {
    function handleScroll() {
      setIsVisible(isPastBackToTopThreshold())
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  if (!isVisible) {
    return null
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      testId={testId}
      aria-label={label}
      leftIcon={<ArrowUp className="h-4 w-4" aria-hidden="true" />}
      className="fixed right-4 z-40 rounded-full border-border bg-surface/95 shadow-sm backdrop-blur sm:right-6"
      style={{ bottom: 'max(1rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))' }}
      onClick={() => {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }}
    >
      {label}
    </Button>
  )
}

function isPastBackToTopThreshold() {
  return window.scrollY > BACK_TO_TOP_SCROLL_THRESHOLD
}
