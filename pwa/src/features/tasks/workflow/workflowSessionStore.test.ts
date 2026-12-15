import { describe, expect, test } from 'vitest'
import {
  createEmptyStartWorkPhotoTags,
  removeStartWorkDraftTag,
  toggleStartWorkDraftPresetTag,
  upsertStartWorkDraftCustomTag,
} from './workflowSessionStore'

describe('workflowSessionStore', () => {
  test('promotes a second preset tag to main when the current main tag is removed', () => {
    let tags = createEmptyStartWorkPhotoTags()

    tags = toggleStartWorkDraftPresetTag(tags, 'stan-ogolny')
    tags = toggleStartWorkDraftPresetTag(tags, 'otoczenie')
    tags = removeStartWorkDraftTag(tags, 'preset', 'stan-ogolny')

    expect(tags).toEqual({
      mainTag: { kind: 'preset', value: 'otoczenie' },
      additionalTags: [],
    })
  })

  test('deduplicates custom tags', () => {
    let tags = createEmptyStartWorkPhotoTags()

    tags = upsertStartWorkDraftCustomTag(tags, 'Szyld')
    tags = upsertStartWorkDraftCustomTag(tags, 'Szyld')

    expect(tags).toEqual({
      mainTag: { kind: 'custom', value: 'Szyld' },
      additionalTags: [],
    })
  })
})
