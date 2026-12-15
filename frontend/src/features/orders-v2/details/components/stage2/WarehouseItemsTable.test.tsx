import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { WarehouseItemsTable, type WarehouseItem } from './WarehouseItemsTable'
import type { OrdersV2Warehouseman } from '../../../ordersV2Api'

const CATALOG = [
  { name: 'Klimatyzacja', defaultQuantity: 1 },
  { name: 'Lodówka', defaultQuantity: 1 },
  { name: 'Regały suche', defaultQuantity: 1 },
]

const WAREHOUSEMEN: OrdersV2Warehouseman[] = [
  {
    warehousemanId: 'wh-1',
    firstName: 'Jan',
    lastName: 'Magazynier',
    phone: '+48 700 000 000',
    email: 'jan@example.test',
    isActive: true,
  },
]

type HarnessProps = {
  initialItems?: WarehouseItem[]
  initialWarehousemanId?: string
  initialTransportNotes?: string
  warehousemen?: OrdersV2Warehouseman[]
  error?: string
  warehousemanError?: string
}

function Harness({
  initialItems = [],
  initialWarehousemanId = '',
  initialTransportNotes = '',
  warehousemen = WAREHOUSEMEN,
  error,
  warehousemanError,
}: HarnessProps) {
  const [items, setItems] = useState<WarehouseItem[]>(initialItems)
  const [warehousemanId, setWarehousemanId] = useState(initialWarehousemanId)
  const [transportNotes, setTransportNotes] = useState(initialTransportNotes)

  return (
    <>
      <WarehouseItemsTable
        catalog={CATALOG}
        items={items}
        warehousemen={warehousemen}
        warehousemanId={warehousemanId}
        transportNotes={transportNotes}
        error={error}
        warehousemanError={warehousemanError}
        onItemsChange={setItems}
        onWarehousemanChange={setWarehousemanId}
        onTransportNotesChange={setTransportNotes}
        t={(key) => key}
      />
      <span data-testid="warehouseman-id-value">{warehousemanId}</span>
      <span data-testid="transport-notes-value">{transportNotes}</span>
      <span data-testid="items-summary">
        {items.map((item) => `${item.name}:${item.quantity}:${item.transportToWarehouse ? 'w' : 'd'}`).join(',')}
      </span>
    </>
  )
}

describe('WarehouseItemsTable', () => {
  test('empty state shows hint and catalog expanded by default', () => {
    render(<Harness />)
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-empty')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-option-0')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).not.toBeInTheDocument()
  })

  test('clicking catalog tile adds row with default transportToWarehouse=true', () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    expect(screen.getByTestId('items-summary')).toHaveTextContent('Klimatyzacja:1:w')
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).toBeInTheDocument()
  })

  test('repeated catalog click increments same row quantity', () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    expect(screen.getByTestId('items-summary')).toHaveTextContent('Klimatyzacja:2:w')
  })

  test('toggle row destination switches between warehouse and disposal', () => {
    render(<Harness initialItems={[{ name: 'Klimatyzacja', quantity: 2, transportToWarehouse: true }]} />)
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-item-destination-0'))
    expect(screen.getByTestId('items-summary')).toHaveTextContent('Klimatyzacja:2:d')
    expect(screen.queryByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).not.toBeInTheDocument()
  })

  test('catalog stays expanded after adding 3 items', () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-1'))
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-2'))
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-option-0')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-warehouse-catalog-toggle')).toHaveAttribute('aria-expanded', 'true')
  })

  test('catalog toggle expands again on click', () => {
    render(<Harness initialItems={[
      { name: 'Klimatyzacja', quantity: 1, transportToWarehouse: true },
      { name: 'Lodówka', quantity: 1, transportToWarehouse: true },
      { name: 'Regały suche', quantity: 1, transportToWarehouse: false },
    ]} />)
    expect(screen.queryByTestId('orders-v2-technical-warehouse-object-option-0')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-catalog-toggle'))
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-option-0')).toBeInTheDocument()
  })

  test('search filters catalog tiles', () => {
    render(<Harness />)
    fireEvent.change(screen.getByTestId('orders-v2-technical-warehouse-object-search'), {
      target: { value: 'klimat' },
    })
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-option-0')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-technical-warehouse-object-option-1')).not.toBeInTheDocument()
  })

  test('add custom row via inline draft input + Enter commits warehouse-bound row', () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-add-custom'))
    const input = screen.getByTestId('orders-v2-technical-warehouse-custom-input')
    fireEvent.change(input, { target: { value: 'Stary piec' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByTestId('items-summary')).toHaveTextContent('Stary piec:1:w')
  })

  test('remove button drops row from list', () => {
    render(<Harness initialItems={[
      { name: 'Klimatyzacja', quantity: 1, transportToWarehouse: true },
      { name: 'Lodówka', quantity: 2, transportToWarehouse: true },
    ]} />)
    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-item-remove-0'))
    expect(screen.getByTestId('items-summary')).toHaveTextContent('Lodówka:2:w')
  })

  test('warehouseman section appears only when at least one row is warehouse-bound', () => {
    render(<Harness initialItems={[{ name: 'Regały suche', quantity: 4, transportToWarehouse: false }]} />)
    expect(screen.queryByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).not.toBeInTheDocument()
  })

  test('error message renders when error prop is set', () => {
    render(<Harness initialItems={[]} error="Required list missing" />)
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-error')).toHaveTextContent('Required list missing')
  })
})
