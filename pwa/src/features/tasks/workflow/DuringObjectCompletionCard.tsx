import { Badge, Button, Card } from '@remodul/ui-web'
import { ArrowLeft, Check } from 'lucide-react'

export function DuringObjectCompletionCard({
  progressLabel,
  title,
  body,
  cta,
  onBackToList,
  testId = 'pwa-during-object-completion-card',
  buttonTestId = 'pwa-during-object-back-to-list',
}: {
  progressLabel: string
  title: string
  body: string
  cta: string
  onBackToList: () => void
  testId?: string
  buttonTestId?: string
}) {
  return (
    <Card testId={testId} tone="success" className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-current/20 bg-current/10">
          <Check className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            <Badge tone="success">{progressLabel}</Badge>
          </div>
          <p className="text-sm leading-6 text-muted">{body}</p>
        </div>
      </div>

      <Button
        testId={buttonTestId}
        size="lg"
        fullWidth
        leftIcon={<ArrowLeft className="h-5 w-5" />}
        onClick={onBackToList}
      >
        {cta}
      </Button>
    </Card>
  )
}
