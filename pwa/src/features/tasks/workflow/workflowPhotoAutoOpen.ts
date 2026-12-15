import { useCallback } from 'react'
import type { Location, NavigateFunction } from 'react-router-dom'

export type WorkflowPhotoAutoOpenRouteState = {
  workflowPhotoAutoOpenCamera?: true
}

export function withWorkflowPhotoAutoOpen<TState extends Record<string, unknown>>(state: TState): TState & WorkflowPhotoAutoOpenRouteState {
  return {
    ...state,
    workflowPhotoAutoOpenCamera: true,
  }
}

function removeWorkflowPhotoAutoOpenState(state: unknown): Record<string, unknown> | null {
  if (!state || typeof state !== 'object') {
    return null
  }

  const nextState = { ...(state as Record<string, unknown>) }
  delete nextState.workflowPhotoAutoOpenCamera

  return Object.keys(nextState).length > 0 ? nextState : null
}

export function useWorkflowPhotoAutoOpenRequest({
  location,
  navigate,
  targetKey,
  enabled,
}: {
  location: Location
  navigate: NavigateFunction
  targetKey: string | null
  enabled: boolean
}) {
  const routeState = location.state as (WorkflowPhotoAutoOpenRouteState & Record<string, unknown>) | null
  const autoOpenCamera = routeState?.workflowPhotoAutoOpenCamera === true && enabled
  const autoOpenRequestKey = autoOpenCamera && targetKey ? `${location.key}:${targetKey}` : undefined

  const consumeWorkflowPhotoAutoOpen = useCallback(() => {
    if (routeState?.workflowPhotoAutoOpenCamera !== true) {
      return
    }

    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: removeWorkflowPhotoAutoOpenState(routeState),
    })
  }, [location.hash, location.pathname, location.search, navigate, routeState])

  return {
    autoOpenCamera,
    autoOpenRequestKey,
    consumeWorkflowPhotoAutoOpen,
  }
}
