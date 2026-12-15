import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { DuringObjectNameCatalogField } from './DuringObjectNameCatalogField'

const copy = {
  hint: 'Wpisz ręcznie albo wybierz z listy typowych obiektów.',
  listLabel: 'Wybierz z listy',
  loading: 'Ładuję listę obiektów...',
  error: 'Nie udało się pobrać listy. Wpisz nazwę ręcznie.',
}

describe('DuringObjectNameCatalogField', () => {
  test('filters catalog suggestions and selects a name without forcing manual typing', () => {
    const onChange = vi.fn()
    const onSelect = vi.fn()
    function Harness() {
      const [value, setValue] = useState('')

      return (
        <DuringObjectNameCatalogField
          id="during-object-name"
          label="Nazwa obiektu"
          value={value}
          catalogItems={[
            { name: 'Klimatyzacja', defaultQuantity: 1 },
            { name: 'Agregat chłodniczy', defaultQuantity: 1 },
            { name: 'Szafa mroźnicza 1D', defaultQuantity: 1 },
          ]}
          catalogStatus="ready"
          copy={copy}
          onBlur={vi.fn()}
          onChange={(nextValue) => {
            onChange(nextValue)
            setValue(nextValue)
          }}
          onSelect={onSelect}
        />
      )
    }

    render(<Harness />)

    fireEvent.focus(screen.getByLabelText('Nazwa obiektu'))
    fireEvent.change(screen.getByLabelText('Nazwa obiektu'), {
      target: { value: 'kli' },
    })

    const list = screen.getByTestId('pwa-during-object-catalog-list')
    expect(within(list).getByRole('button', { name: 'Klimatyzacja' })).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: 'Agregat chłodniczy' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-object-catalog-option-0'))

    expect(onChange).toHaveBeenCalledWith('kli')
    expect(onSelect).toHaveBeenCalledWith('Klimatyzacja')
  })

  test('keeps manual entry available when the catalog cannot be loaded', () => {
    const onChange = vi.fn()

    render(
      <DuringObjectNameCatalogField
        id="during-object-name"
        label="Nazwa obiektu"
        value=""
        catalogItems={[]}
        catalogStatus="error"
        copy={copy}
        onBlur={vi.fn()}
        onChange={onChange}
        onSelect={vi.fn()}
      />,
    )

    fireEvent.focus(screen.getByLabelText('Nazwa obiektu'))

    expect(screen.getByText('Nie udało się pobrać listy. Wpisz nazwę ręcznie.')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-catalog-list')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Nazwa obiektu'), {
      target: { value: 'Ręcznie wpisany obiekt' },
    })

    expect(onChange).toHaveBeenCalledWith('Ręcznie wpisany obiekt')
  })

  test('shows the full catalog list when the input is empty so the foreman can browse every predefined object', () => {
    const items = [
      'Klimatyzacja', 'Lodówka na alkohol', 'Szafka na papierosy', 'Agregat chłodniczy',
      'Roller grill', 'Wizualizacja wewnętrzna', 'Zamrażarka Aro', 'Kontakt grill',
      'Wizualizacja zewnętrzna', 'Piec',
    ].map((name) => ({ name, defaultQuantity: 1 }))

    render(
      <DuringObjectNameCatalogField
        id="during-object-name"
        label="Nazwa obiektu"
        value=""
        catalogItems={items}
        catalogStatus="ready"
        copy={copy}
        onBlur={vi.fn()}
        onChange={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    fireEvent.focus(screen.getByLabelText('Nazwa obiektu'))

    const list = screen.getByTestId('pwa-during-object-catalog-list')
    expect(within(list).getAllByRole('button')).toHaveLength(items.length)
    expect(within(list).getByRole('button', { name: 'Piec' })).toBeInTheDocument()
  })

  test('keeps unmatched manual entry from opening a touch-blocking empty panel', () => {
    const onChange = vi.fn()
    function Harness() {
      const [value, setValue] = useState('')

      return (
        <DuringObjectNameCatalogField
          id="during-object-name"
          label="Nazwa obiektu"
          value={value}
          catalogItems={[{ name: 'Klimatyzacja', defaultQuantity: 1 }]}
          catalogStatus="ready"
          copy={copy}
          onBlur={vi.fn()}
          onChange={(nextValue) => {
            onChange(nextValue)
            setValue(nextValue)
          }}
          onSelect={vi.fn()}
        />
      )
    }

    render(<Harness />)

    fireEvent.focus(screen.getByLabelText('Nazwa obiektu'))
    fireEvent.change(screen.getByLabelText('Nazwa obiektu'), {
      target: { value: 'Skraplacz 4' },
    })

    expect(onChange).toHaveBeenCalledWith('Skraplacz 4')
    expect(screen.queryByTestId('pwa-during-object-catalog-list')).not.toBeInTheDocument()
  })
})
