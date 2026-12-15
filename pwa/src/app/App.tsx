import { RouterProvider } from 'react-router-dom'
import { router } from './router'
import { PwaProviders } from '../providers/PwaProviders'

export function App() {
  return (
    <PwaProviders>
      <RouterProvider router={router} />
    </PwaProviders>
  )
}
