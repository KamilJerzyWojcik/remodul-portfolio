import type { PwaTaskWorkflowPhotoTag, StartWorkPhotoTags } from './workflowTypes'

type TagLike = PwaTaskWorkflowPhotoTag

function areSameTag(left: TagLike | null, right: TagLike | null): boolean {
  return left?.kind === right?.kind && left?.value === right?.value
}

function areSameAdditionalTags(left: readonly TagLike[], right: readonly TagLike[]): boolean {
  if (left.length !== right.length) {
    return false
  }

  return left.every((tag, index) => areSameTag(tag, right[index] ?? null))
}

export function hasChangedStartWorkTagSelection(
  photo: StartWorkPhotoTags,
  draft: StartWorkPhotoTags,
): boolean {
  if (!areSameTag(photo.mainTag, draft.mainTag)) {
    return true
  }

  return !areSameAdditionalTags(photo.additionalTags, draft.additionalTags)
}
