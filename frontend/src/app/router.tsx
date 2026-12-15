import { createBrowserRouter } from 'react-router-dom'
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage'
import { ClientDashboardPage } from '../features/client/ClientDashboardPage'
import { ClientPartnershipsPage } from '../features/client/ClientPartnershipsPage'
import { ContractorDashboardPage } from '../features/contractor/ContractorDashboardPage'
import { ContractorCompanyProfilePage } from '../features/contractor/ContractorCompanyProfilePage'
import { ContractorForemenPage } from '../features/contractor/ContractorForemenPage'
import { ContractorPartnershipsPage } from '../features/contractor/ContractorPartnershipsPage'
import { ContractPage } from '../features/contracts/ContractPage'
import { OrdersV2DashboardPage } from '../features/orders-v2/OrdersV2DashboardPage'
import { OrdersV2OrderPage } from '../features/orders-v2/OrdersV2OrderPage'
import { OrdersV2WorkDocumentationPage } from '../features/orders-v2/OrdersV2WorkDocumentationPage'
import { CoordinatorOrderDocumentsPage } from '../features/orders-v2/coordinator-flow/CoordinatorOrderDocumentsPage'
import { CoordinatorOrderOverviewPage } from '../features/orders-v2/coordinator-flow/CoordinatorOrderOverviewPage'
import { OrdersV2CoordinatorSubcontractorsPage } from '../features/orders-v2/OrdersV2CoordinatorSubcontractorsPage'
import { OrdersV2CoordinatorWorkersPage } from '../features/orders-v2/OrdersV2CoordinatorWorkersPage'
import { OrdersV2ContractorCoordinatorsPage } from '../features/orders-v2/OrdersV2ContractorCoordinatorsPage'
import { OrdersV2ClientSpecialistsPage } from '../features/orders-v2/OrdersV2ClientSpecialistsPage'
import { OrdersV2NoAccessPage } from '../features/orders-v2/OrdersV2NoAccessPage'
import { OrdersV2PartnersPage } from '../features/orders-v2/OrdersV2PartnersPage'
import { OrdersV2WarehousemenPage } from '../features/orders-v2/OrdersV2WarehousemenPage'
import { OrdersV2CoordinatorDispatchBoardPage } from '../features/orders-v2/OrdersV2CoordinatorDispatchBoardPage'
import { OrdersV2CoordinatorCroPage } from '../features/orders-v2/OrdersV2CoordinatorCroPage'
import { OrdersV2SpecialistCreatePage } from '../features/orders-v2/OrdersV2SpecialistCreatePage'
import { OrdersV2SubcontractorWorkersPage } from '../features/orders-v2/OrdersV2SubcontractorWorkersPage'
import { OrdersV2PlanningCalendarPage } from '../features/orders-v2/OrdersV2PlanningCalendarPage'
import { AuthIndexRedirect } from '../features/auth/AuthIndexRedirect'
import { LoginRoute } from '../features/auth/LoginRoute'
import { RequireOrdersRole } from '../features/auth/RequireOrdersRole'
import { RequireRole } from '../features/auth/RequireRole'
import { AppShell } from './layout/AppShell'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <AuthIndexRedirect /> },
      { path: 'login', element: <LoginRoute /> },
      { path: 'admin', element: <RequireRole role="Admin"><AdminDashboardPage /></RequireRole> },
      {
        path: 'orders-v2/specialist',
        element: <RequireOrdersRole roles={['Specjalista']}><OrdersV2DashboardPage ordersRole="Specjalista" /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/specialist/calendar',
        element: <RequireOrdersRole roles={['Specjalista']}><OrdersV2PlanningCalendarPage ordersRole="Specjalista" /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/client/personnel/specialists',
        element: <RequireOrdersRole roles={['Klient']}><OrdersV2ClientSpecialistsPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/specialist/new',
        element: <RequireOrdersRole roles={['Specjalista']}><OrdersV2SpecialistCreatePage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/specialist/partners',
        element: <RequireOrdersRole roles={['Specjalista']}><OrdersV2PartnersPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/specialist/warehousemen',
        element: <RequireOrdersRole roles={['Specjalista']}><OrdersV2WarehousemenPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/no-access',
        element: <RequireOrdersRole roles={['Magazynier']}><OrdersV2NoAccessPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/coordinator',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2DashboardPage ordersRole="Koordynator" /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/coordinator/calendar',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2CoordinatorDispatchBoardPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/coordinator/cro',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2CoordinatorCroPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/contractor/personnel/coordinators',
        element: <RequireOrdersRole roles={['Wykonawca']}><OrdersV2ContractorCoordinatorsPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/coordinator/personnel/subcontractors',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2CoordinatorSubcontractorsPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/coordinator/personnel/workers',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2CoordinatorWorkersPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/subcontractor',
        element: <RequireOrdersRole roles={['Podwykonawca']}><OrdersV2DashboardPage ordersRole="Podwykonawca" /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/subcontractor/calendar',
        element: <RequireOrdersRole roles={['Podwykonawca']}><OrdersV2PlanningCalendarPage ordersRole="Podwykonawca" /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/subcontractor/workers',
        element: <RequireOrdersRole roles={['Podwykonawca']}><OrdersV2SubcontractorWorkersPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/orders/:orderId',
        element: <RequireOrdersRole roles={['Specjalista', 'Koordynator', 'Podwykonawca']}><OrdersV2OrderPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/orders/:orderId/overview',
        element: <RequireOrdersRole roles={['Koordynator']}><CoordinatorOrderOverviewPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/orders/:orderId/documents',
        element: <RequireOrdersRole roles={['Koordynator']}><CoordinatorOrderDocumentsPage /></RequireOrdersRole>,
      },
      {
        path: 'orders-v2/orders/:orderId/work-documentation',
        element: <RequireOrdersRole roles={['Koordynator']}><OrdersV2WorkDocumentationPage /></RequireOrdersRole>,
      },
      {
        path: 'client',
        element: <RequireRole role="Client" blockedOrdersRoles={['Specjalista', 'Magazynier']}><ClientDashboardPage /></RequireRole>,
      },
      {
        path: 'client/partnerships',
        element: <RequireRole role="Client" blockedOrdersRoles={['Specjalista', 'Magazynier']}><ClientPartnershipsPage /></RequireRole>,
      },
      {
        path: 'client/contracts/:contractId',
        element: <RequireRole role="Client" blockedOrdersRoles={['Specjalista', 'Magazynier']}><ContractPage /></RequireRole>,
      },
      {
        path: 'contractor',
        element: <RequireRole role="Contractor" blockedOrdersRoles={['Koordynator', 'Podwykonawca', 'Pracownik']}><ContractorDashboardPage /></RequireRole>,
      },
      {
        path: 'contractor/foremen',
        element: <RequireRole role="Contractor" blockedOrdersRoles={['Koordynator', 'Podwykonawca', 'Pracownik']}><ContractorForemenPage /></RequireRole>,
      },
      {
        path: 'contractor/company',
        element: <RequireRole role="Contractor" blockedOrdersRoles={['Koordynator', 'Podwykonawca', 'Pracownik']}><ContractorCompanyProfilePage /></RequireRole>,
      },
      {
        path: 'contractor/partnerships',
        element: <RequireRole role="Contractor" blockedOrdersRoles={['Koordynator', 'Podwykonawca', 'Pracownik']}><ContractorPartnershipsPage /></RequireRole>,
      },
      {
        path: 'contractor/contracts/:contractId',
        element: <RequireRole role="Contractor" blockedOrdersRoles={['Koordynator', 'Podwykonawca', 'Pracownik']}><ContractPage /></RequireRole>,
      },
    ],
  },
])
