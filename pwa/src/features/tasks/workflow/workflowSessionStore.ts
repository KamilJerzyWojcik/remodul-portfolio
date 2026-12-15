import type { StartWorkPhotoTag, StartWorkPhotoTags } from './workflowTypes'

function normalizeTagValue(value: string): string {
  return value.trim()
}

function isSameTag(left: StartWorkPhotoTag, right: StartWorkPhotoTag): boolean {
  return left.kind === right.kind && left.value === right.value
}

function areTagsEqual(left: StartWorkPhotoTag | null, right: StartWorkPhotoTag): boolean {
  return !!left && left.kind === right.kind && left.value === right.value
}

function normalizeTags(tags: StartWorkPhotoTag[]): StartWorkPhotoTag[] {
  const next: StartWorkPhotoTag[] = []
  for (const tag of tags) {
    const normalizedValue = normalizeTagValue(tag.value)
    if (!normalizedValue) {
      continue
    }

    const normalizedTag = { kind: tag.kind, value: normalizedValue } satisfies StartWorkPhotoTag
    if (next.some((item) => isSameTag(item, normalizedTag))) {
      continue
    }

    next.push(normalizedTag)
  }

  return next
}

function removeTagFromList(tags: StartWorkPhotoTag[], tag: StartWorkPhotoTag): StartWorkPhotoTag[] {
  return tags.filter((item) => !isSameTag(item, tag))
}

function promoteNextMainTag(tags: StartWorkPhotoTags): StartWorkPhotoTags {
  if (tags.mainTag || tags.additionalTags.length === 0) {
    return tags
  }

  const [nextMain, ...rest] = tags.additionalTags
  return {
    mainTag: nextMain,
    additionalTags: rest,
  }
}

export function createEmptyStartWorkPhotoTags(input?: Partial<StartWorkPhotoTags>): StartWorkPhotoTags {
  const mainTag = input?.mainTag
    ? {
        kind: input.mainTag.kind,
        value: normalizeTagValue(input.mainTag.value),
      }
    : null
  const additionalTags = normalizeTags(input?.additionalTags ?? []).filter((tag) => !areTagsEqual(mainTag, tag))

  return {
    mainTag,
    additionalTags,
  }
}

export function toggleStartWorkDraftPresetTag(tags: StartWorkPhotoTags, value: string): StartWorkPhotoTags {
  const tag = { kind: 'preset', value: normalizeTagValue(value) } satisfies StartWorkPhotoTag
  if (!tag.value) {
    return tags
  }

  if (areTagsEqual(tags.mainTag, tag)) {
    return promoteNextMainTag({
      mainTag: null,
      additionalTags: [...tags.additionalTags],
    })
  }

  if (tags.additionalTags.some((item) => isSameTag(item, tag))) {
    return {
      ...tags,
      additionalTags: removeTagFromList(tags.additionalTags, tag),
    }
  }

  if (!tags.mainTag) {
    return {
      ...tags,
      mainTag: tag,
    }
  }

  return {
    ...tags,
    additionalTags: [...tags.additionalTags, tag],
  }
}

export function upsertStartWorkDraftCustomTag(tags: StartWorkPhotoTags, value: string): StartWorkPhotoTags {
  const tag = { kind: 'custom', value: normalizeTagValue(value) } satisfies StartWorkPhotoTag
  if (!tag.value) {
    return tags
  }

  if (areTagsEqual(tags.mainTag, tag) || tags.additionalTags.some((item) => isSameTag(item, tag))) {
    return tags
  }

  if (!tags.mainTag) {
    return {
      ...tags,
      mainTag: tag,
    }
  }

  return {
    ...tags,
    additionalTags: [...tags.additionalTags, tag],
  }
}

export function removeStartWorkDraftTag(
  tags: StartWorkPhotoTags,
  kind: StartWorkPhotoTag['kind'],
  value: string,
): StartWorkPhotoTags {
  const tag = { kind, value: normalizeTagValue(value) } satisfies StartWorkPhotoTag
  if (!tag.value) {
    return tags
  }

  if (areTagsEqual(tags.mainTag, tag)) {
    return promoteNextMainTag({
      mainTag: null,
      additionalTags: [...tags.additionalTags],
    })
  }

  return {
    ...tags,
    additionalTags: removeTagFromList(tags.additionalTags, tag),
  }
}
