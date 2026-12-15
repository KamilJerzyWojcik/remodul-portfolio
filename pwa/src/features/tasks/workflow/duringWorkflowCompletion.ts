import { buildObjectListItems, getRemoteCro, getRemoteObjects, mergeCro, toObjectPayload } from './duringWorkflowModel'
import type { DuringWorkflowDraft } from './duringWorkflowTypes'
import type { PwaTaskWorkflow } from './workflowTypes'

export type DuringWorkflowCompletionPayload = {
  objects: Array<ReturnType<typeof toObjectPayload>>
  croGas:
    | {
        mode: 'measured' | 'deferred_to_coordinator'
        quantityKg: string | null
        nameplate: { clientPhotoId: string | null; mediaId: string | null } | null
        scaleWithCylinder: { clientPhotoId: string | null; mediaId: string | null } | null
      }
    | null
}

export function buildDuringWorkflowCompletionPayload(
  workflow: PwaTaskWorkflow | null,
  draft: DuringWorkflowDraft,
): DuringWorkflowCompletionPayload {
  const objects = buildObjectListItems(workflow, draft).map((item) => {
    const remoteObject = getRemoteObjects(workflow).find((candidate) => candidate.objectId === item.objectId) ?? null
    const localObject = draft.objects[item.objectId] ?? null
    return toObjectPayload(remoteObject, localObject)
  })
  const remoteCro = getRemoteCro(workflow)
  const cro = mergeCro(remoteCro, draft.cro)

  return {
    objects,
    croGas: cro.required
      ? {
          mode: cro.status === 'deferred_to_coordinator' ? 'deferred_to_coordinator' : 'measured',
          quantityKg: cro.status === 'deferred_to_coordinator' ? null : cro.quantityKg.trim(),
          nameplate: cro.photos.find((photo) => photo.key === 'nameplate' && photo.done)
            ? {
                clientPhotoId: draft.cro?.photos.nameplate?.clientPhotoId ?? remoteCro.photos.nameplate?.clientMediaId ?? null,
                mediaId: draft.cro?.photos.nameplate?.mediaId ?? remoteCro.photos.nameplate?.mediaId ?? null,
              }
            : null,
          scaleWithCylinder: cro.photos.find((photo) => photo.key === 'scaleWithCylinder' && photo.done)
            ? {
                clientPhotoId: draft.cro?.photos.scaleWithCylinder?.clientPhotoId ?? remoteCro.photos.scaleWithCylinder?.clientMediaId ?? null,
                mediaId: draft.cro?.photos.scaleWithCylinder?.mediaId ?? remoteCro.photos.scaleWithCylinder?.mediaId ?? null,
              }
            : null,
        }
      : null,
  }
}
