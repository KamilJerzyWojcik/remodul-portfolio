import { ukCommonMessages } from './common'
import { ukShellMessages } from './shell'
import { ukAuthMessages } from './auth'
import { ukTasksMessages } from './tasks'
import { ukPartnerMessages } from './partner'
import { ukWarehousemanMessages } from './warehouseman'
import { ukWorkflowMessages } from './workflow'
import { ukRuntimeMessages } from './runtime'

export const ukMessages = {
  ...ukCommonMessages,
  ...ukShellMessages,
  ...ukAuthMessages,
  ...ukTasksMessages,
  ...ukPartnerMessages,
  ...ukWarehousemanMessages,
  ...ukWorkflowMessages,
  ...ukRuntimeMessages,
} as const
