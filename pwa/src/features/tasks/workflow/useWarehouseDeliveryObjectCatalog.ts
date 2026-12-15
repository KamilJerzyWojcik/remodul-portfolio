import { useEffect, useState } from 'react'
import { isAbortError } from '../../../shared/api/apiClient'
import {
  listWarehouseDeliveryObjectCatalog,
  type PwaWarehouseDeliveryObjectCatalogItem,
} from './workflowApi'

export type WarehouseDeliveryObjectCatalogStatus = 'idle' | 'loading' | 'ready' | 'error'

export type WarehouseDeliveryObjectCatalogState = {
  items: PwaWarehouseDeliveryObjectCatalogItem[]
  status: WarehouseDeliveryObjectCatalogStatus
}

export function useWarehouseDeliveryObjectCatalog(): WarehouseDeliveryObjectCatalogState {
  const [state, setState] = useState<WarehouseDeliveryObjectCatalogState>({
    items: [],
    status: 'loading',
  })

  useEffect(() => {
    const controller = new AbortController()

    listWarehouseDeliveryObjectCatalog(controller.signal)
      .then((items) => {
        setState({
          items,
          status: 'ready',
        })
      })
      .catch((error) => {
        if (isAbortError(error)) {
          return
        }

        setState({
          items: [],
          status: 'error',
        })
      })

    return () => controller.abort()
  }, [])

  return state
}
