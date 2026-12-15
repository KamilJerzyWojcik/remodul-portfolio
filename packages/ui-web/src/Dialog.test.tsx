import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from './index.js'

test('renders an accessible dialog and dismisses it with Escape', async () => {
  const onOpenChange = vi.fn()

  render(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nowa wersja</DialogTitle>
          <DialogDescription>Odśwież aplikację, aby przejść na nowy release.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button autoFocus>Aktualizuj</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>,
  )

  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Aktualizuj' })).toHaveFocus()

  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
})

test('renders a bottom sheet with safe mobile padding and dismiss control', () => {
  const onOpenChange = vi.fn()

  render(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Powiadomienia</SheetTitle>
          <SheetDescription>Włącz push, aby dostać alert o nowej wersji aplikacji.</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <Button className="touch-target-48">Włącz</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>,
  )

  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Włącz' }).className).toContain('touch-target-48')
  expect(screen.getByRole('dialog').className).toContain('safe-area-bottom')

  fireEvent.click(screen.getByRole('button', { name: 'Zamknij' }))

  expect(onOpenChange).toHaveBeenCalledWith(false)
})
