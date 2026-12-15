import { describe, expect, it } from 'vitest'
import { checklistLabel, historyLabel } from './detailsSelectors'

describe('detailsSelectors', () => {
  it('maps coordinator warehouse history event to a user-facing label', () => {
    expect(historyLabel('CoordinatorWarehouseDeliveryObjectsUpdated')).toBe(
      'Zaktualizowano obiekty do odbioru magazynowego.',
    )
  })

  it('uses concise work documentation checklist labels', () => {
    expect(checklistLabel('workDocumentation')).toBe('Dokumentacja prac')
    expect(checklistLabel('modernizationProtocol')).toBe('Protokol modernizacji')
  })
})
