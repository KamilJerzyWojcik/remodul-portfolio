import type React from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@remodul/ui-web'

type RuntimeNoticeCardProps = {
  testId: 'pwa-push-permission-dialog'
  title: string
  description: string
  children?: React.ReactNode
  footer: React.ReactNode
}

export function RuntimeNoticeCard({
  testId,
  title,
  description,
  children,
  footer,
}: RuntimeNoticeCardProps) {
  return (
    <aside
      data-testid={testId}
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-lg rounded-lg border border-border bg-surface p-5 shadow-lg"
      role="status"
      aria-live="polite"
    >
      <div className="space-y-2 pr-6">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </div>

      {children}

      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {footer}
      </div>
    </aside>
  )
}

type RuntimePromptDialogProps = {
  testId: 'pwa-update-dialog'
  title: string
  description: string
  onDismiss: () => void
  dismissDisabled?: boolean
  children?: React.ReactNode
  footer: React.ReactNode
}

export function RuntimePromptDialog({
  testId,
  title,
  description,
  onDismiss,
  dismissDisabled = false,
  children,
  footer,
}: RuntimePromptDialogProps) {
  const preventDismissIfNeeded = (event: { preventDefault: () => void }) => {
    if (dismissDisabled) {
      event.preventDefault()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open && !dismissDisabled ? onDismiss() : undefined)}>
      <DialogContent
        data-testid={testId}
        className="gap-5"
        hideCloseButton={dismissDisabled}
        onPointerDownOutside={preventDismissIfNeeded}
        onEscapeKeyDown={preventDismissIfNeeded}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {children}

        <DialogFooter className="flex-col gap-3 sm:flex-row sm:justify-end">
          {footer}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
