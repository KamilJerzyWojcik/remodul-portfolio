/**
 * Specialist Module
 * 
 * This barrel file exports all specialist-related components, hooks, and utilities.
 * The specialist module handles functionality for the "Specjalista" role including:
 * - Order creation workflow
 * - Technical data entry (Stage 2)
 * - Partner management
 * - Planning calendar view
 * 
 * File Structure:
 * ├── pages/
 * │   ├── SpecialistCreatePage.tsx     - 3-step wizard for new orders
 * │   ├── SpecialistDashboardPage.tsx  - Order list with tabs
 * │   ├── SpecialistCalendarPage.tsx   - 14-day planning view
 * │   └── SpecialistPartnersPage.tsx   - Partner management
 * ├── components/
 * │   ├── wizard/                      - Wizard step components
 * │   ├── forms/                       - Form sections
 * │   └── calendar/                    - Calendar components
 * └── hooks/
 *     └── useSpecialistCreateForm.ts   - Form state management
 */

// =============================================================================
// PAGES (re-exports from parent directory)
// =============================================================================

export { OrdersV2SpecialistCreatePage } from '../OrdersV2SpecialistCreatePage'
export { OrdersV2DashboardPage } from '../OrdersV2DashboardPage'
export { OrdersV2PlanningCalendarPage } from '../OrdersV2PlanningCalendarPage'
export { OrdersV2ClientSpecialistsPage } from '../OrdersV2ClientSpecialistsPage'

// =============================================================================
// STAGE 2 COMPONENTS (Specialist Technical Data)
// =============================================================================

export { SpecialistTechnicalSection } from '../details/components/stage2/SpecialistTechnicalSection'
export { Stage2SpecialistPanel } from '../details/components/stage2/Stage2SpecialistPanel'

// =============================================================================
// CREATE FORM COMPONENTS
// =============================================================================

export { SpecialistExecutionDatePicker } from '../create/SpecialistExecutionDatePicker'

// =============================================================================
// HOOKS
// =============================================================================

export { useSpecialistCreateForm } from '../create/useSpecialistCreateForm'

// =============================================================================
// PLANNING COMPONENTS
// =============================================================================

export { PlanningGrid } from '../planning/PlanningGrid'
export { PlanningKpiStrip } from '../planning/PlanningKpiStrip'
export { PlanningDayModal } from '../planning/PlanningDayModal'

// =============================================================================
// VIEW MODELS & TYPES
// =============================================================================

export type {
  SpecialistExecutionDateFormVm,
  SpecialistExecutionDateCalendarVm,
} from '../create/SpecialistExecutionDatePicker'
