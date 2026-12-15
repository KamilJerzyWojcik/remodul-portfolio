import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { PwaTaskWorkflow } from '../workflowTypes'
import {
  getOrCreatePhotoEvidenceRuntime,
  prunePhotoEvidenceRuntimeRegistry,
  type PhotoEvidenceRuntimeConfig,
} from './photoEvidenceRuntime'

const getForemanWorkflowMock = vi.fn()

vi.mock('../workflowApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../workflowApi')>()
  return {
    ...actual,
    getForemanWorkflow: (...args: unknown[]) => getForemanWorkflowMock(...args),
  }
})

vi.mock('../workflowOfflineStore', () => ({
  startWorkOfflineStore: {
    readSnapshot: vi.fn().mockResolvedValue(null),
    writeSnapshot: vi.fn().mockResolvedValue(undefined),
    deleteSnapshot: vi.fn().mockResolvedValue(undefined),
    readBlob: vi.fn().mockResolvedValue(null),
    writeBlob: vi.fn().mockResolvedValue(undefined),
    deleteBlob: vi.fn().mockResolvedValue(undefined),
  },
}))

type Resolver = (workflow: PwaTaskWorkflow) => void

function buildWorkflow(tag: string): PwaTaskWorkflow {
  return { workflowProgress: { currentStep: 'during' }, __tag: tag } as unknown as PwaTaskWorkflow
}

function startRuntimeWithInFlightRefresh(scopeKey: string) {
  const resolvers: Resolver[] = []
  getForemanWorkflowMock.mockImplementation(
    () => new Promise<PwaTaskWorkflow>((resolve) => {
      resolvers.push(resolve)
    }),
  )

  const config: PhotoEvidenceRuntimeConfig = {
    flowId: 'before',
    initialIsLoading: true,
    orderId: 'order-1',
    ownerKey: 'owner-1',
    scopeKey,
  }
  const runtime = getOrCreatePhotoEvidenceRuntime(config)
  runtime.updateEnvironment({
    handleConfirmedSessionLoss: vi.fn(),
    sessionTrust: 'verified',
    status: 'authenticated',
  })
  runtime.start()

  return { runtime, resolvers }
}

describe('PhotoEvidenceRuntime.refreshWorkflow force option', () => {
  beforeEach(() => {
    getForemanWorkflowMock.mockReset()
  })

  afterEach(() => {
    prunePhotoEvidenceRuntimeRegistry(null)
  })

  test('force refresh resolves only after a fresh fetch started past the in-flight one', async () => {
    const { runtime, resolvers } = startRuntimeWithInFlightRefresh('owner-1::order-1::force')

    // start() kicks off GET#1 (in-flight, unresolved).
    await vi.waitFor(() => expect(resolvers.length).toBe(1))

    let forceSettled = false
    const forcePromise = runtime.refreshWorkflow({ force: true }).then(() => {
      forceSettled = true
    })

    // Resolve the stale in-flight GET#1.
    resolvers[0](buildWorkflow('stale'))

    // A guaranteed-fresh GET#2 must start, and the force promise must NOT settle yet.
    await vi.waitFor(() => expect(resolvers.length).toBe(2))
    expect(forceSettled).toBe(false)

    // Resolve the fresh GET#2.
    resolvers[1](buildWorkflow('fresh'))
    await forcePromise

    expect((runtime.getSnapshot().workflow as unknown as { __tag: string }).__tag).toBe('fresh')
    expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2)
  })

  test('non-force refresh keeps deduping onto the in-flight fetch', async () => {
    const { runtime, resolvers } = startRuntimeWithInFlightRefresh('owner-1::order-1::dedup')

    await vi.waitFor(() => expect(resolvers.length).toBe(1))

    let settled = false
    const pending = runtime.refreshWorkflow().then(() => {
      settled = true
    })

    resolvers[0](buildWorkflow('stale'))
    await pending

    // Non-force resolves as soon as the in-flight fetch completes (stale).
    expect(settled).toBe(true)
    expect((runtime.getSnapshot().workflow as unknown as { __tag: string }).__tag).toBe('stale')
  })
})
