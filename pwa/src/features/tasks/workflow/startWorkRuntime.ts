import {
  getOrCreatePhotoEvidenceRuntime,
  prunePhotoEvidenceRuntimeRegistry,
  type PhotoEvidenceRuntime,
  type PhotoEvidenceRuntimeConfig,
  type PhotoEvidenceRuntimeState,
} from './photoEvidence/photoEvidenceRuntime'

export type StartWorkRuntimeState = PhotoEvidenceRuntimeState

type StartWorkRuntimeConfig = Omit<PhotoEvidenceRuntimeConfig, 'flowId'> & {
  flow?: PhotoEvidenceRuntimeConfig['flowId']
}

/**
 * @deprecated Use photoEvidence/photoEvidenceRuntime for shared before/after photo evidence flows.
 */
export type StartWorkRuntime = PhotoEvidenceRuntime

/**
 * @deprecated Use getOrCreatePhotoEvidenceRuntime with flowId='before' or flowId='after'.
 */
export function getOrCreateStartWorkRuntime(config: StartWorkRuntimeConfig): PhotoEvidenceRuntime {
  return getOrCreatePhotoEvidenceRuntime({
    ...config,
    flowId: config.flow ?? 'before',
  })
}

/**
 * @deprecated Use getOrCreatePhotoEvidenceRuntime with flowId='after'.
 */
export function getOrCreateAfterWorkRuntime(
  config: Omit<PhotoEvidenceRuntimeConfig, 'flowId'>,
): PhotoEvidenceRuntime {
  return getOrCreatePhotoEvidenceRuntime({
    ...config,
    flowId: 'after',
  })
}

/**
 * @deprecated Use prunePhotoEvidenceRuntimeRegistry.
 */
export const pruneStartWorkRuntimeRegistry = prunePhotoEvidenceRuntimeRegistry

/**
 * @deprecated Use prunePhotoEvidenceRuntimeRegistry.
 */
export const pruneAfterWorkRuntimeRegistry = prunePhotoEvidenceRuntimeRegistry
