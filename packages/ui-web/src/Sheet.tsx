import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from './utils.js'

type SheetSide = 'top' | 'right' | 'bottom' | 'left'

const sideStyles: Record<SheetSide, string> = {
  top: cn(
    'inset-x-0 top-0 rounded-b-surface border-b',
    'data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top',
  ),
  right: cn(
    'inset-y-0 right-0 h-full w-[min(100%,28rem)] border-l',
    'data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right',
  ),
  bottom: cn(
    'inset-x-0 bottom-0 rounded-t-[1.75rem] border-t safe-area-bottom',
    'data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
  ),
  left: cn(
    'inset-y-0 left-0 h-full w-[min(100%,28rem)] border-r',
    'data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left',
  ),
}

export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetPortal = DialogPrimitive.Portal
export const SheetClose = DialogPrimitive.Close

export const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(function SheetOverlay({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        'fixed inset-0 z-50 bg-black/48 backdrop-blur-sm',
        'data-[state=open]:animate-in data-[state=closed]:animate-out',
        'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  )
})

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    side?: SheetSide
    hideCloseButton?: boolean
  }
>(function SheetContent({ side = 'right', className, children, hideCloseButton = false, ...props }, ref) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'fixed z-50 grid gap-4 bg-surface p-6 shadow-lg',
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
          sideStyles[side],
          className,
        )}
        {...props}
      >
        {!hideCloseButton ? (
          <DialogPrimitive.Close
            className="ui-focus-ring absolute right-4 top-4 rounded-control p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Zamknij</span>
          </DialogPrimitive.Close>
        ) : null}
        {children}
      </DialogPrimitive.Content>
    </SheetPortal>
  )
})

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5 text-left', className)} {...props} />
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-3 sm:flex-row sm:justify-end', className)} {...props} />
}

export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function SheetTitle({ className, ...props }, ref) {
  return <DialogPrimitive.Title ref={ref} className={cn('text-lg font-semibold text-ink', className)} {...props} />
})

export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function SheetDescription({ className, ...props }, ref) {
  return <DialogPrimitive.Description ref={ref} className={cn('text-sm leading-6 text-muted', className)} {...props} />
})
