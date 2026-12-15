import {
  buildSpecialistTechnicalSectionsVm,
  type SpecialistTechnicalFormValues,
} from './specialistTechnicalFormModel'
import type { WarehouseItem } from '../components/stage2/WarehouseItemsTable'

function makeValues(
  overrides?: Partial<SpecialistTechnicalFormValues>,
): SpecialistTechnicalFormValues {
  const { warehouseRequestedObjects = [], additionalTechnicalAttachments = [], ...restOverrides } = overrides ?? {}

  return {
    activityDescription: '',
    keysLocation: '',
    oldTechnologyPdf: '',
    newTechnologyPdf: '',
    workGuidelines: '',
    copperInstallationScope: '',
    aggregatesLocation: '',
    aggregatesLocationAttachmentStoredPath: '',
    aggregatesLocationAttachmentFileName: '',
    aggregatesLocationAttachmentContentType: '',
    crewWorkLimitations: '',
    transportNotes: '',
    warehousemanId: '',
    warehousemanName: '',
    additionalTechnicalAttachments,
    additionalInformation: '',
    ...restOverrides,
    warehouseRequestedObjects,
  }
}

const warehouseBoundItem = (name: string, quantity = 1): WarehouseItem => ({
  name,
  quantity,
  transportToWarehouse: true,
})

const disposalItem = (name: string, quantity = 1): WarehouseItem => ({
  name,
  quantity,
  transportToWarehouse: false,
})

describe('specialistTechnicalFormModel', () => {
  test('requires activity description as the first specialist technical section', () => {
    const emptyVm = buildSpecialistTechnicalSectionsVm(makeValues())

    expect(Object.keys(emptyVm.sections)[0]).toBe('activity')
    expect(emptyVm.sections.activity).toMatchObject({
      totalCount: 1,
      completedCount: 0,
    })

    const filledVm = buildSpecialistTechnicalSectionsVm(makeValues({
      activityDescription: 'Remodeling',
    }))

    expect(filledVm.sections.activity).toMatchObject({
      totalCount: 1,
      completedCount: 1,
    })
  })

  test('materials section requires only crewWorkLimitations when list is empty or disposal-only', () => {
    expect(buildSpecialistTechnicalSectionsVm(makeValues()).sections.materials).toMatchObject({
      totalCount: 1,
      completedCount: 0,
    })

    expect(
      buildSpecialistTechnicalSectionsVm(
        makeValues({ crewWorkLimitations: '08:00-16:00' }),
      ).sections.materials,
    ).toMatchObject({
      totalCount: 1,
      completedCount: 1,
    })

    expect(
      buildSpecialistTechnicalSectionsVm(
        makeValues({
          crewWorkLimitations: '08:00-16:00',
          warehouseRequestedObjects: [disposalItem('Regaly biale', 3)],
        }),
      ).sections.materials,
    ).toMatchObject({
      totalCount: 1,
      completedCount: 1,
    })
  })

  test('materials section requires warehouseman once any item is warehouse-bound', () => {
    expect(
      buildSpecialistTechnicalSectionsVm(
        makeValues({
          crewWorkLimitations: '08:00-16:00',
          warehouseRequestedObjects: [warehouseBoundItem('Klimatyzacja', 2)],
        }),
      ).sections.materials,
    ).toMatchObject({
      totalCount: 2,
      completedCount: 1,
    })

    expect(
      buildSpecialistTechnicalSectionsVm(
        makeValues({
          crewWorkLimitations: '08:00-16:00',
          warehouseRequestedObjects: [warehouseBoundItem('Klimatyzacja', 2)],
          warehousemanId: 'wh-1',
          warehousemanName: 'Jan',
        }),
      ).sections.materials,
    ).toMatchObject({
      totalCount: 2,
      completedCount: 2,
    })
  })

  test('never returns completed count greater than total count', () => {
    const vm = buildSpecialistTechnicalSectionsVm(
      makeValues({
        crewWorkLimitations: '08:00-16:00',
        additionalInformation: 'Kontakt na miejscu',
      }),
    )

    Object.values(vm.sections).forEach((section) => {
      expect(section.completedCount).toBeGreaterThanOrEqual(0)
      expect(section.completedCount).toBeLessThanOrEqual(section.totalCount)
    })
  })
})
