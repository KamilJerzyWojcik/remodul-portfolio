import {
  TECHNICAL_REQUIRED_FIELDS,
  collectMissingTechnicalFields,
  hasAllTechnicalFields,
} from './detailsTechnicalValidation'

describe('detailsTechnicalValidation', () => {
  test('exports stable required field order', () => {
    expect(TECHNICAL_REQUIRED_FIELDS).toEqual([
      'activityDescription',
      'keysLocation',
      'oldTechnologyPdf',
      'newTechnologyPdf',
      'workGuidelines',
      'copperInstallationScope',
      'crewWorkLimitations',
    ])
  })

  test('detects complete technical payload', () => {
    expect(hasAllTechnicalFields({
      activityDescription: 'Remodeling',
      keysLocation: 'U ochrony',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: 'Pion A',
      crewWorkLimitations: '08:00-16:00',
    })).toBe(true)
  })

  test('collects missing technical fields in declaration order', () => {
    expect(collectMissingTechnicalFields({
      activityDescription: '',
      keysLocation: ' ',
      oldTechnologyPdf: '',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: '',
      crewWorkLimitations: '08:00-16:00',
    })).toEqual([
      'activityDescription',
      'keysLocation',
      'oldTechnologyPdf',
      'copperInstallationScope',
    ])
    expect(hasAllTechnicalFields({
      activityDescription: '',
      keysLocation: ' ',
      oldTechnologyPdf: '',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: '',
      crewWorkLimitations: '08:00-16:00',
    })).toBe(false)
  })

  test('treats zero-width only values as missing', () => {
    expect(collectMissingTechnicalFields({
      activityDescription: 'Likwidacja',
      keysLocation: '​',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: 'Pion A',
      crewWorkLimitations: '​​',
    })).toEqual([
      'keysLocation',
      'crewWorkLimitations',
    ])

    expect(hasAllTechnicalFields({
      activityDescription: 'Likwidacja',
      keysLocation: '​',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: 'Pion A',
      crewWorkLimitations: '​​',
    })).toBe(false)
  })

  test('treats unicode format characters as missing', () => {
    expect(collectMissingTechnicalFields({
      activityDescription: 'Remodeling',
      keysLocation: '‎',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Maska',
      copperInstallationScope: 'Pion A',
      crewWorkLimitations: '‏',
    })).toEqual([
      'keysLocation',
      'crewWorkLimitations',
    ])
  })
})
