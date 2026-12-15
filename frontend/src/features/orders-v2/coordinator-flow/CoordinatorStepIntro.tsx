import { Info } from 'lucide-react'
import { Callout } from '../../../shared/ui/Callout'

type CoordinatorStepIntroProps = {
  title: string
  description: string
}

export function CoordinatorStepIntro({ title, description }: CoordinatorStepIntroProps) {
  return (
    <div className="grid gap-3">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      <Callout
        tone="info"
        role="none"
        testId="coordinator-flow-step-instruction"
        className="max-w-3xl"
      >
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium leading-6">{description}</p>
        </div>
      </Callout>
    </div>
  )
}
