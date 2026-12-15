import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { PwaAppShell } from './shell/PwaAppShell'
import { PwaOptionsPage } from './shell/PwaOptionsPage'
import { AuthIndexRedirect, LoginRoute, RequireAuth } from '../features/auth/AuthRoutes'
import { AssignedTaskDetailsPage, AssignedTasksIndexPage, AssignedTasksRuntimeBoundary, RequireOrdersRole } from '../features/tasks/AssignedTasksRoutes'
import { PartnerModernizationProtocolPhotoPage } from '../features/partner-tasks/PartnerModernizationProtocolPhotoPage'
import { PartnerTaskReviewPage } from '../features/partner-tasks/PartnerTaskReviewPage'
import { WarehousemanObjectDetailsPage } from '../features/warehouseman-tasks/WarehousemanObjectDetailsPage'
import { WarehousemanReceiptSlotPage } from '../features/warehouseman-tasks/WarehousemanReceiptSlotPage'
import { WarehousemanTaskCompletedPage } from '../features/warehouseman-tasks/WarehousemanTaskCompletedPage'
import { TaskWorkflowDuringCroPage } from '../features/tasks/workflow/TaskWorkflowDuringCroPage'
import { TaskWorkflowDuringNotePage } from '../features/tasks/workflow/TaskWorkflowDuringNotePage'
import { TaskWorkflowDuringObjectPage } from '../features/tasks/workflow/TaskWorkflowDuringObjectPage'
import { TaskWorkflowDuringShotPage } from '../features/tasks/workflow/TaskWorkflowDuringShotPage'
import { TaskWorkflowDuringPage } from '../features/tasks/workflow/TaskWorkflowDuringPage'
import { TaskWorkflowAfterCompletedPage } from '../features/tasks/workflow/TaskWorkflowAfterCompletedPage'
import { TaskWorkflowAfterFinalizePage } from '../features/tasks/workflow/TaskWorkflowAfterFinalizePage'
import { TaskWorkflowAfterEditorPage } from '../features/tasks/workflow/TaskWorkflowAfterEditorPage'
import { TaskWorkflowAfterPage } from '../features/tasks/workflow/TaskWorkflowAfterPage'
import { TaskWorkflowStartWorkEditorPage } from '../features/tasks/workflow/TaskWorkflowStartWorkEditorPage'
import { TaskWorkflowStartWorkPage } from '../features/tasks/workflow/TaskWorkflowStartWorkPage'

export const routes: RouteObject[] = [
  {
    element: <PwaAppShell />,
    children: [
      { path: '/', element: <AuthIndexRedirect /> },
      { path: '/login', element: <LoginRoute /> },
      { path: '/options', element: <PwaOptionsPage /> },
      {
        path: '/tasks',
        element: (
          <RequireAuth>
            <AssignedTasksRuntimeBoundary />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <AssignedTasksIndexPage /> },
          {
            path: ':orderId/objects/:objectId/receipt/:slotKey',
            element: (
              <RequireOrdersRole allowed={['Magazynier']}>
                <WarehousemanReceiptSlotPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/objects/:objectId',
            element: (
              <RequireOrdersRole allowed={['Magazynier']}>
                <WarehousemanObjectDetailsPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/warehouseman-completed',
            element: (
              <RequireOrdersRole allowed={['Magazynier']}>
                <WarehousemanTaskCompletedPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/modernization-protocol/photos',
            element: (
              <RequireOrdersRole allowed={['Partner']}>
                <PartnerModernizationProtocolPhotoPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId',
            element: (
              <RequireOrdersRole allowed={['Pracownik', 'Partner', 'Magazynier', 'Koordynator']}>
                <AssignedTaskDetailsPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/review/:flow',
            element: (
              <RequireOrdersRole allowed={['Partner']}>
                <PartnerTaskReviewPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/start-work',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowStartWorkPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/start-work/slot/:slotId',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowStartWorkEditorPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/start-work/extra/:entryId',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowStartWorkEditorPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/during',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowDuringPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/during/object/:objectId',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowDuringObjectPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/during/object/:objectId/shot/:shotKey',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowDuringShotPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/during/notes/new',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowDuringNotePage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/during/cro',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowDuringCroPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/after',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowAfterPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/after/completed',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowAfterCompletedPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/after/finalize',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowAfterFinalizePage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/after/slot/:slotId',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowAfterEditorPage />
              </RequireOrdersRole>
            ),
          },
          {
            path: ':orderId/workflow/after/extra/:entryId',
            element: (
              <RequireOrdersRole allowed={['Pracownik']}>
                <TaskWorkflowAfterEditorPage />
              </RequireOrdersRole>
            ),
          },
        ],
      },
      { path: '*', element: <AuthIndexRedirect /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
