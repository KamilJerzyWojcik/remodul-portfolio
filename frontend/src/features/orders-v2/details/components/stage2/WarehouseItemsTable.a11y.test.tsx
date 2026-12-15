import { render } from '@testing-library/react'
import axe from 'axe-core'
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

function Harness({ initial = [] as WarehouseItem[] }) {
  const [items, setItems] = useState<WarehouseItem[]>(initial)
  const [warehousemanId, setWarehousemanId] = useState('')
  const [transportNotes, setTransportNotes] = useState('')

  return (
    <WarehouseItemsTable
      catalog={CATALOG}
      items={items}
      warehousemen={WAREHOUSEMEN}
      warehousemanId={warehousemanId}
      transportNotes={transportNotes}
      onItemsChange={setItems}
      onWarehousemanChange={setWarehousemanId}
      onTransportNotesChange={setTransportNotes}
      t={(key) => key}
    />
  )
}

async function runAxe(container: HTMLElement) {
  return await axe.run(container, {
    rules: {
      // axe color-contrast requires getBoundingClientRect with actual paint; jsdom
      // doesn't paint, so we skip it. Color contrast is manually verified.
      'color-contrast': { enabled: false },
      // region rule requires landmark wrappers (main/region/article); component
      // renders into a div wrapper without a landmark by design - parent layout
      // provides the landmark.
      region: { enabled: false },
    },
  })
}

describe('WarehouseItemsTable accessibility (axe-core)', () => {
  test('empty state passes axe checks', async () => {
    const { container } = render(<Harness />)
    const results = await runAxe(container)
    expect(results.violations).toEqual([])
  })

  test('warehouse-bound rows pass axe checks (3 items, all warehouse)', async () => {
    const { container } = render(<Harness initial={[
      { name: 'Klimatyzacja', quantity: 2, transportToWarehouse: true },
      { name: 'Lodówka', quantity: 1, transportToWarehouse: true },
      { name: 'Regały suche', quantity: 4, transportToWarehouse: true },
    ]} />)
    const results = await runAxe(container)
    expect(results.violations).toEqual([])
  })

  test('mixed warehouse/disposal rows pass axe checks', async () => {
    const { container } = render(<Harness initial={[
      { name: 'Klimatyzacja', quantity: 2, transportToWarehouse: true },
      { name: 'Lodówka', quantity: 1, transportToWarehouse: false },
      { name: 'Regały suche', quantity: 4, transportToWarehouse: false },
    ]} />)
    const results = await runAxe(container)
    expect(results.violations).toEqual([])
  })
})
