export type WorkflowStage = 'stage2' | 'stage3' | 'stage4'

export type StepState = 'done' | 'current' | 'blocked' | 'optional'

export type ActorScope = 'coordinator' | 'specialist' | 'subcontractor'

export type WorkflowStepVm = {
  id: string
  stage: WorkflowStage
  title: string
  description: string
  state: StepState
  actor: ActorScope
  visible: boolean
  readonlySnapshot?: boolean
  testId: string
}

export type StagePanelVm = {
  stage: WorkflowStage
  title: string
  completed: WorkflowStepVm[]
  pending: WorkflowStepVm[]
}

export type ChecklistVmItem = {
  key: string
  complete: boolean
}
