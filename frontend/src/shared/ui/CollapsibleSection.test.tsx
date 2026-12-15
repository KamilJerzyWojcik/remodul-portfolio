import { fireEvent, render, screen } from '@testing-library/react'
import { CollapsibleSection } from './CollapsibleSection'

describe('CollapsibleSection', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  test('przywraca stan sekcji ze storage', () => {
    localStorage.setItem('remodul_section_orders-stage', 'true')

    render(
      <CollapsibleSection id="orders-stage" title="Sekcja" defaultExpanded={false}>
        <div>Zawartosc sekcji</div>
      </CollapsibleSection>,
    )

    expect(screen.getByText('Zawartosc sekcji')).toBeInTheDocument()
  })

  test('forceExpanded ma pierwszeństwo nad lokalnym stanem', () => {
    localStorage.setItem('remodul_section_orders-stage', 'false')

    render(
      <CollapsibleSection id="orders-stage" title="Sekcja" forceExpanded>
        <div>Zawartosc sekcji</div>
      </CollapsibleSection>,
    )

    expect(screen.getByText('Zawartosc sekcji')).toBeInTheDocument()
  })

  test('w trybie controlled nie zapisuje stanu do storage', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

    render(
      <CollapsibleSection id="orders-stage" title="Sekcja" forceExpanded>
        <div>Zawartosc sekcji</div>
      </CollapsibleSection>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Sekcja' }))

    expect(setItemSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem('remodul_section_orders-stage')).toBeNull()
    expect(screen.getByText('Zawartosc sekcji')).toBeInTheDocument()
  })
})
