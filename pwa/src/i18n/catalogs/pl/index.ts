import { plCommonMessages } from './common'
import { plShellMessages } from './shell'
import { plAuthMessages } from './auth'
import { plTasksMessages } from './tasks'
import { plPartnerMessages } from './partner'
import { plWarehousemanMessages } from './warehouseman'
import { plWorkflowMessages } from './workflow'
import { plRuntimeMessages } from './runtime'

export const plMessages = {
  ...plCommonMessages,
  ...plShellMessages,
  ...plAuthMessages,
  ...plTasksMessages,
  ...plPartnerMessages,
  ...plWarehousemanMessages,
  ...plWorkflowMessages,
  ...plRuntimeMessages,
} as const
