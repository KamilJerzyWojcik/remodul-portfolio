# Orders v2 Dashboard Selectors

## Scope
- Smoke selectors for phase 04 shell dashboards:
  - `Specjalista`
  - `Koordynator`
  - `Podwykonawca`

## Core Dashboard Selectors
- `orders-v2-dashboard-specialist`
- `orders-v2-dashboard-coordinator`
- `orders-v2-subcontractor-dashboard`
- `orders-v2-table`
- `orders-v2-row`
- `orders-v2-open-details`
- `orders-v2-empty`
- `orders-v2-error`
- `orders-v2-column-sla`
- `orders-v2-column-priority`
- `orders-v2-column-next-action`
- `orders-v2-column-crew-status`
- `orders-v2-sla-badge`
- `orders-v2-priority-badge`
- `orders-v2-next-action-label`
- `orders-v2-row-crew-status`

## Filter Selectors
- `orders-v2-filter-requiresAction`
- `orders-v2-filter-inProgress`
- `orders-v2-filter-invoiceChecklist`
- `orders-v2-filter-closed`

## Details Selectors
- `orders-v2-details-page`
- `orders-v2-details-order-number`
- `orders-v2-details-form-stage`
- `orders-v2-details-business-status`
- `orders-v2-details-error`
- `orders-v2-stage-stepper`
- `orders-v2-stage-step-order-intake`
- `orders-v2-stage-step-technical-data`
- `orders-v2-stage-step-settlement-summary`
- `orders-v2-confirmation-modal`
- `orders-v2-confirmation-title`
- `orders-v2-confirmation-cancel`
- `orders-v2-confirmation-confirm`

## Specialist Flow Selectors (Phase 05)
- `orders-v2-specialist-new-order`
- `orders-v2-specialist-create-page`
- `orders-v2-create-order-type`
- `orders-v2-create-contractor`
- `orders-v2-create-wizard-next`
- `orders-v2-create-partner-search`
- `orders-v2-create-partner-option-{partnerId}`
- `orders-v2-create-location`
- `orders-v2-create-sap-number`
- `orders-v2-create-execution-date`
- `orders-v2-create-exception-approval-banner`
- `orders-v2-create-save-draft`
- `orders-v2-create-next`
- `orders-v2-technical-keys-location`
- `orders-v2-technical-old-technology-pdf`
- `orders-v2-technical-new-technology-pdf`
- `orders-v2-technical-guidelines`
- `orders-v2-technical-copper-installation-scope`
- `orders-v2-technical-aggregates-location`
- `orders-v2-technical-crew-work-limitations`
- `orders-v2-technical-warehouse-items-table`
- `orders-v2-technical-warehouse-object-option-N` (catalog tile in WarehouseItemsTable)
- `orders-v2-technical-warehouse-object-quantity-N` (quantity input per row)
- `orders-v2-technical-warehouse-item-destination-N` (warehouse/disposal toggle)
- `orders-v2-technical-warehouse-item-remove-N`
- `orders-v2-technical-warehouse-items-warehouseman-section` (conditional callout)
- `orders-v2-technical-items-to-warehouse` (transport notes textarea, conditional)
- `orders-v2-technical-warehouseman-select`
- `orders-v2-technical-additional-information`
- `orders-v2-technical-save`
- `orders-v2-technical-mark-ready`
- `orders-v2-details-exception-pending`
- `orders-v2-stage2-panel`
- `orders-v2-specialist-stage2-status-highlight`
- `orders-v2-stage3-panel-specialist-readonly`
- `orders-v2-specialist-stage3-amount`
- `orders-v2-specialist-stage3-invoice-issued`
- `orders-v2-specialist-stage3-work-documentation`
- `orders-v2-specialist-stage3-checklist`

## Specialist Partners Module Selectors
- `orders-v2-partners-page`
- `orders-v2-partner-add`
- `orders-v2-partner-first-name`
- `orders-v2-partner-last-name`
- `orders-v2-partner-phone`
- `orders-v2-partner-email`
- `orders-v2-partner-submit`
- `orders-v2-partners-table`
- `orders-v2-partner-row-{email}`
- `orders-v2-partner-edit-{email}`
- `orders-v2-partner-deactivate-{email}`

## Coordinator Flow Selectors (Phase 06)
- `orders-v2-filter-invoiceChecklist`
- `orders-v2-exception-decision-panel`
- `orders-v2-exception-approve`
- `orders-v2-exception-reject`
- `coordinator-flow-page`
- `coordinator-flow-step-estimate`
- `coordinator-flow-estimated-amount`
- `coordinator-flow-estimate-save`
- `coordinator-flow-step-crew-assignment`
- `coordinator-flow-worker-toggle-{workerId}`
- `coordinator-flow-worker-set-foreman-{workerId}`
- `coordinator-flow-crew-save`
- `coordinator-flow-step-execution-handoff`
- `coordinator-flow-start-execution`
- `coordinator-flow-step-work-documentation-review`
- `coordinator-flow-open-work-documentation`
- `coordinator-flow-generate-work-documentation`
- `coordinator-flow-approve-work-documentation`
- `coordinator-flow-mark-execution-done`
- `coordinator-flow-modernization-protocol-section`
- `coordinator-flow-modernization-protocol-download-generated`
- `coordinator-flow-modernization-protocol-download-signed`
- `coordinator-flow-modernization-protocol-approve`
- `coordinator-flow-modernization-protocol-request-revision`
- `orders-v2-invoice-checklist`

## Subcontractor Flow Selectors (Phase 07)
- `orders-v2-subcontractor-foreman`
- `orders-v2-subcontractor-workers`
- `orders-v2-subcontractor-confirm-crew`
- `orders-v2-subcontractor-crew-error`
- `orders-v2-subcontractor-crew-completed`
- `orders-v2-subcontractor-location`
- `orders-v2-subcontractor-execution-date`
- `orders-v2-subcontractor-coordinator-contact`

## Personnel Modules Selectors (Phase 13)
- `nav-orders-v2-specialist-dashboard`
- `nav-orders-v2-specialist-partners`
- `nav-orders-v2-client-specialists`
- `nav-orders-v2-contractor-coordinators`
- `nav-orders-v2-coordinator-dashboard`
- `orders-v2-specialists-page`
- `orders-v2-specialists-display-name`
- `orders-v2-specialists-login`
- `orders-v2-specialists-submit`
- `orders-v2-specialist-row-{login}`
- `orders-v2-specialist-edit-{login}`
- `orders-v2-specialist-reset-password-{login}`
- `orders-v2-specialist-deactivate-{login}`
- `orders-v2-coordinators-page`
- `orders-v2-coordinators-display-name`
- `orders-v2-coordinators-login`
- `orders-v2-coordinators-submit`
- `orders-v2-coordinator-row-{login}`
- `orders-v2-coordinator-edit-{login}`
- `orders-v2-coordinator-reset-password-{login}`
- `orders-v2-coordinator-deactivate-{login}`
- `orders-v2-subcontractor-priority-panel`
- `orders-v2-priority-missing-foreman`
- `orders-v2-priority-missing-foreman-count`
- `orders-v2-priority-missing-workers`
- `orders-v2-priority-missing-workers-count`
- `orders-v2-coordinator-subcontractors-page`
- `orders-v2-subcontractors-add`
- `orders-v2-subcontractor-first-name`
- `orders-v2-subcontractor-last-name`
- `orders-v2-subcontractor-phone`
- `orders-v2-subcontractor-email`
- `orders-v2-subcontractor-submit`
- `orders-v2-subcontractors-table`
- `orders-v2-subcontractor-row-{email}`
- `orders-v2-subcontractor-edit-{email}`
- `orders-v2-subcontractor-reset-password-{email}`
- `orders-v2-subcontractor-deactivate-{email}`
- `orders-v2-personnel-generated-password`
- `orders-v2-personnel-generated-password-value`
- `orders-v2-personnel-generated-password-copy`
- `orders-v2-coordinator-workers-page`
- `orders-v2-subcontractor-workers-page`
- `orders-v2-workers-add`
- `orders-v2-worker-first-name`
- `orders-v2-worker-last-name`
- `orders-v2-worker-phone`
- `orders-v2-worker-email`
- `orders-v2-worker-submit`
- `orders-v2-workers-table`
- `orders-v2-worker-row-{email}`
- `orders-v2-worker-edit-{email}`
- `orders-v2-worker-deactivate-{email}`

- `orders-v2-notification-open`
- `orders-v2-notification-mark-read`
- `orders-v2-notifications-empty`
- `orders-v2-history-timeline`
- `orders-v2-history-row`
- `orders-v2-history-empty`
