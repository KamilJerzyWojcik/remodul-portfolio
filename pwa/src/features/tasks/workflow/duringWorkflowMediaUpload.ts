import {
  buildWorkflowMutationId,
  completeForemanMediaUpload,
  initForemanMedia,
  uploadForemanMediaContent,
} from './workflowApi'

export async function uploadCompletedDuringMedia(orderId: string,
  file: File,
  input: {
    clientPhotoId: string
    context: 'during' | 'during_cro'
    objectId?: string | null
    shotKey?: string | null
  },
): Promise<{ mediaId: string; clientPhotoId: string; contentType: string | null }> {
  const initResponse = await initForemanMedia(orderId, {
    clientMediaId: input.clientPhotoId,
    context: input.context,
    objectId: input.objectId ?? null,
    shotKey: input.shotKey ?? null,
    mime: file.type || 'image/jpeg',
    size: file.size,
    sha256: null,
    mutationId: buildWorkflowMutationId('during-media-init'),
  })

  await uploadForemanMediaContent(orderId, initResponse.mediaId, file)
  await completeForemanMediaUpload(orderId, initResponse.mediaId, {
    clientMediaId: input.clientPhotoId,
    tags: null,
  }, buildWorkflowMutationId('during-media-complete'))

  return {
    mediaId: initResponse.mediaId,
    clientPhotoId: input.clientPhotoId,
    contentType: file.type || 'image/jpeg',
  }
}
