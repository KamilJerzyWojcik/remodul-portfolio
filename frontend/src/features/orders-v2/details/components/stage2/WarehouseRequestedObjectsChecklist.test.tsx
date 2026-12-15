import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { WarehouseRequestedObjectsChecklist } from './WarehouseRequestedObjectsChecklist'
import type { OrdersV2WarehouseRequestedObject } from '../../../ordersV2Api'

const CATALOG = [
  { name: 'Regały suche', defaultQuantity: 1 },
  { name: 'Klimatyzacja', defaultQuantity: 1 },
]

function Harness({ initial = [] as OrdersV2WarehouseRequestedObject[] }) {
  const [items, setItems] = useState(initial)
  return (
    <WarehouseRequestedObjectsChecklist
      catalog={CATALOG}
      selected={items}
      onChange={setItems}
      t={(key) => key}
    />
  )
}

describe('WarehouseRequestedObjectsChecklist quantity input', () => {
  test('allows temporary empty string while editing and restores on blur', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 3 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0') as HTMLInputElement
    expect(input).toHaveValue(3)

    fireEvent.change(input, { target: { value: '' } })
    expect(input.value).toBe('')

    fireEvent.blur(input)
    expect(input).toHaveValue(3)
  })

  test('paste replaces current value', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 1 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')

    fireEvent.change(input, { target: { value: '5' } })
    expect(input).toHaveValue(5)
  })

  test('clamps over-max to MAX_QUANTITY on change', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 1 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')

    fireEvent.change(input, { target: { value: '99' } })
    expect(input).toHaveValue(50)
  })

  test('clears empty on blur back to previous parent value (not to 1 unless previous was 1)', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 7 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0') as HTMLInputElement

    fireEvent.change(input, { target: { value: '' } })
    fireEvent.blur(input)
    expect(input).toHaveValue(7)
  })

  test('has visible focus styling via ui-field-focus utility', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 1 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')
    expect(input.className).toMatch(/ui-field-focus/)
  })

  test('hides native browser spinner via ui-number-input utility', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 1 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')
    expect(input.className).toMatch(/ui-number-input/)
  })

  test('syncs raw text when external add (catalog click) increments quantity', () => {
    render(<Harness initial={[{ name: 'Regały suche', quantity: 1 }]} />)
    const input = screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')
    expect(input).toHaveValue(1)

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    expect(input).toHaveValue(2)
  })
})
