/* eslint-disable react-hooks/exhaustive-deps */
import { type DependencyList, useEffect } from 'react'

export function useAbortableEffect(
  effect: (signal: AbortSignal) => void | Promise<void>,
  deps: DependencyList,
): void {
  useEffect(() => {
    const controller = new AbortController()
    void effect(controller.signal)

    return () => {
      controller.abort()
    }
  }, deps)
}
