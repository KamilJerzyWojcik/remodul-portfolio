import { enCommonMessages } from './common'
import { enShellMessages } from './shell'
import { enAuthMessages } from './auth'
import { enTasksMessages } from './tasks'
import { enPartnerMessages } from './partner'
import { enWarehousemanMessages } from './warehouseman'
import { enWorkflowMessages } from './workflow'
import { enRuntimeMessages } from './runtime'

export const enMessages = {
  ...enCommonMessages,
  ...enShellMessages,
  ...enAuthMessages,
  ...enTasksMessages,
  ...enPartnerMessages,
  ...enWarehousemanMessages,
  ...enWorkflowMessages,
  ...enRuntimeMessages,
} as const
