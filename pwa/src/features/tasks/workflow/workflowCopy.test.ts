import { describe, expect, test } from 'vitest'
import { createCatalogTranslator } from '../../../i18n/catalogTranslator'
import { buildWorkflowPresentationCopy, buildTaskWorkflowCardCopy } from './workflowCopy'

describe('workflow copy adapters', () => {
  test('provide Ukrainian copy for the task detail workflow card and K1/K3 presentation', () => {
    const translator = createCatalogTranslator('uk')
    const presentationCopy = buildWorkflowPresentationCopy(translator)
    const cardCopy = buildTaskWorkflowCardCopy(translator)

    expect(cardCopy.eyebrow).toBe('Хід робіт')
    expect(cardCopy.stepMeta.current).toBe('Зараз')
    expect(presentationCopy.activeWorkStatusLabel).toBe('Робота триває')
    expect(presentationCopy.requiredSlots[0]).toMatchObject({
      slotId: 'worksite',
      label: 'Місце роботи',
    })
    expect(presentationCopy.afterRequiredSlots[0]).toMatchObject({
      slotId: 'room-after-demolition',
      label: 'Приміщення після демонтажу',
    })
    expect(presentationCopy.formatRequiredProgress(2, 3)).toBe('2/3 фото готові')
  })
})
