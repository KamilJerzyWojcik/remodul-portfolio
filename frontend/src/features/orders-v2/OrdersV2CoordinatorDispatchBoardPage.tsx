import { CoordinatorDispatchBoardPage } from './coordinator-dispatch-board/CoordinatorDispatchBoardPage'

type Props = {
  todayOverrideIso?: string
}

export function OrdersV2CoordinatorDispatchBoardPage(props: Props) {
  return <CoordinatorDispatchBoardPage {...props} />
}
