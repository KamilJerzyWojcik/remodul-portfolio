import { describe, expect, it } from 'vitest'
import { buildInvoiceChecklist, buildOrdersV2Stepper } from './detailsPresentation'

describe('buildOrdersV2Stepper', () => {
  it('oznacza etap 2 jako aktywny dla ZbieranieInformacji', () => {
    const steps = buildOrdersV2Stepper('ZbieranieInformacji')

    expect(steps).toHaveLength(4)
    expect(steps[0]?.stage).toBe('Inicjalizacja')
    expect(steps[0]?.state).toBe('completed')
    expect(steps[1]?.stage).toBe('ZbieranieInformacji')
    expect(steps[1]?.state).toBe('current')
    expect(steps[2]?.stage).toBe('WRealizacji')
    expect(steps[2]?.state).toBe('upcoming')
    expect(steps[3]?.stage).toBe('WystawianieFaktury')
    expect(steps[3]?.state).toBe('upcoming')
  })

  it('oznacza etap 4 jako aktywny dla WystawianieFaktury', () => {
    const steps = buildOrdersV2Stepper('WystawianieFaktury')

    expect(steps[3]?.state).toBe('current')
    expect(steps[0]?.state).toBe('completed')
    expect(steps[1]?.state).toBe('completed')
    expect(steps[2]?.state).toBe('completed')
  })

  it('oznacza etap 3 jako aktywny dla WRealizacji', () => {
    const steps = buildOrdersV2Stepper('WRealizacji')

    expect(steps[2]?.state).toBe('current')
    expect(steps[0]?.state).toBe('completed')
    expect(steps[1]?.state).toBe('completed')
  })
})

describe('buildInvoiceChecklist', () => {
  it('mapuje komplet 8 pozycji checklisty do faktury', () => {
    const checklist = buildInvoiceChecklist({
      executionDate: '2026-03-01',
      location: 'Warszawa, ul. Kwiatowa 2',
      specialist: 'Jan Specjalista',
      partner: 'Anna Partner',
      estimatedAmount: '1500',
      sapNumber: 'SAP-001',
      workDocumentation: 'work-documentation.pdf',
      modernizationProtocol: 'protocol.pdf',
    })

    expect(checklist).toHaveLength(8)
    expect(checklist.every((item) => item.complete)).toBe(true)
  })

  it('oznacza brakujace pola jako niekompletne', () => {
    const checklist = buildInvoiceChecklist({
      executionDate: '2026-03-01',
      location: '',
      specialist: 'Jan Specjalista',
      partner: 'Anna Partner',
      estimatedAmount: '',
      sapNumber: 'SAP-001',
      workDocumentation: '',
      modernizationProtocol: '',
    })

    const location = checklist.find((item) => item.key === 'location')
    const amount = checklist.find((item) => item.key === 'estimatedAmount')
    const workDocumentation = checklist.find((item) => item.key === 'workDocumentation')

    expect(location?.complete).toBe(false)
    expect(amount?.complete).toBe(false)
    expect(workDocumentation?.complete).toBe(false)
  })

  it('dodaje pozycje dokumentacji prac przed protokolem modernizacji', () => {
    const checklist = buildInvoiceChecklist({
      executionDate: '2026-03-01',
      location: 'Warszawa, ul. Kwiatowa 2',
      specialist: 'Jan Specjalista',
      partner: 'Anna Partner',
      estimatedAmount: '1500',
      sapNumber: 'SAP-001',
      workDocumentation: '',
      modernizationProtocol: '',
    })

    const workDocumentation = checklist.find((item) => item.key === 'workDocumentation')
    const modernizationProtocol = checklist.find((item) => item.key === 'modernizationProtocol')

    expect(checklist.map((item) => item.key)).toEqual([
      'executionDate',
      'location',
      'specialist',
      'partner',
      'estimatedAmount',
      'sapNumber',
      'workDocumentation',
      'modernizationProtocol',
    ])
    expect(workDocumentation?.complete).toBe(false)
    expect(modernizationProtocol?.complete).toBe(false)
  })
})
