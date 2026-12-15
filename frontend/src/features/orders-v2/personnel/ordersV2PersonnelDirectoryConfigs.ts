import * as ordersV2Api from '../ordersV2Api'
import type {
  OrdersV2PersonnelDirectoryConfig,
  OrdersV2PersonnelDirectoryInput,
  OrdersV2PersonnelDirectoryItem,
} from './OrdersV2PersonnelDirectory'

const toPartner = (item: ordersV2Api.OrdersV2Partner): OrdersV2PersonnelDirectoryItem => ({
  id: item.partnerId,
  firstName: item.firstName,
  lastName: item.lastName,
  phone: item.phone,
  email: item.email,
  isActive: item.isActive,
})

const toWarehouseman = (item: ordersV2Api.OrdersV2Warehouseman): OrdersV2PersonnelDirectoryItem => ({
  id: item.warehousemanId,
  firstName: item.firstName,
  lastName: item.lastName,
  phone: item.phone,
  email: item.email,
  isActive: item.isActive,
})

const toManagedUser = (item: ordersV2Api.OrdersV2ManagedUser): OrdersV2PersonnelDirectoryItem => ({
  id: item.accountId,
  firstName: item.firstName,
  lastName: item.lastName,
  phone: item.phone,
  email: item.email,
  isActive: item.isActive,
})

const toSubcontractor = (item: ordersV2Api.OrdersV2Subcontractor): OrdersV2PersonnelDirectoryItem => ({
  id: item.subcontractorId,
  firstName: item.firstName,
  lastName: item.lastName,
  phone: item.phone,
  email: item.email,
  isActive: item.isActive,
})

const toWorker = (item: ordersV2Api.OrdersV2Worker): OrdersV2PersonnelDirectoryItem => ({
  id: item.workerId,
  firstName: item.firstName,
  lastName: item.lastName,
  phone: item.phone,
  email: item.email,
  isActive: item.isActive,
})

const withGeneratedPassword = <T extends OrdersV2PersonnelDirectoryItem>(
  item: T,
  generatedPassword: string,
) => ({
  ...item,
  generatedPassword,
})

export const ordersV2PartnersPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-partners-page',
  baseTestId: 'orders-v2-partner',
  titleKey: 'ordersV2.partners.title',
  addKey: 'ordersV2.partners.add',
  emptyKey: 'ordersV2.partners.empty',
  tablePersonKey: 'ordersV2.partners.table.partner',
  operations: {
    list: async () => (await ordersV2Api.listPartners(true)).map(toPartner),
    create: async (input: OrdersV2PersonnelDirectoryInput) => {
      const response = await ordersV2Api.createPartner(input)
      return withGeneratedPassword(toPartner(response), response.generatedPassword)
    },
    update: async (id, input) => toPartner(await ordersV2Api.updatePartner(id, input)),
    resetPassword: (id) => ordersV2Api.resetPartnerPassword(id),
    deactivate: async (id) => toPartner(await ordersV2Api.deactivatePartner(id)),
  },
}

export const ordersV2WarehousemenPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-warehousemen-page',
  baseTestId: 'orders-v2-warehouseman',
  titleKey: 'ordersV2.warehousemen.title',
  addKey: 'ordersV2.warehousemen.add',
  emptyKey: 'ordersV2.warehousemen.empty',
  tablePersonKey: 'ordersV2.warehousemen.table.warehouseman',
  operations: {
    list: async () => (await ordersV2Api.listWarehousemen(true)).map(toWarehouseman),
    create: async (input) => {
      const response = await ordersV2Api.createWarehouseman(input)
      return withGeneratedPassword(toWarehouseman(response), response.generatedPassword)
    },
    update: async (id, input) => toWarehouseman(await ordersV2Api.updateWarehouseman(id, input)),
    resetPassword: (id) => ordersV2Api.resetWarehousemanPassword(id),
    deactivate: async (id) => toWarehouseman(await ordersV2Api.deactivateWarehouseman(id)),
  },
}

export const ordersV2SpecialistsPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-specialists-page',
  baseTestId: 'orders-v2-specialist',
  titleKey: 'ordersV2.personnel.specialists.title',
  addKey: 'ordersV2.personnel.specialists.add',
  emptyKey: 'ordersV2.personnel.specialists.empty',
  tablePersonKey: 'ordersV2.personnel.specialists.table.specialist',
  operations: {
    list: async () => (await ordersV2Api.listSpecialists(true)).map(toManagedUser),
    create: async (input) => {
      const response = await ordersV2Api.createSpecialist(input)
      return withGeneratedPassword(toManagedUser(response), response.generatedPassword)
    },
    update: async (id, input) => toManagedUser(await ordersV2Api.updateSpecialist(id, input)),
    resetPassword: (id) => ordersV2Api.resetSpecialistPassword(id),
    deactivate: async (id) => toManagedUser(await ordersV2Api.deactivateSpecialist(id)),
  },
}

export const ordersV2CoordinatorsPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-coordinators-page',
  baseTestId: 'orders-v2-coordinator',
  titleKey: 'ordersV2.personnel.coordinators.title',
  addKey: 'ordersV2.personnel.coordinators.add',
  emptyKey: 'ordersV2.personnel.coordinators.empty',
  tablePersonKey: 'ordersV2.personnel.coordinators.table.coordinator',
  operations: {
    list: async () => (await ordersV2Api.listCoordinators(true)).map(toManagedUser),
    create: async (input) => {
      const response = await ordersV2Api.createCoordinator(input)
      return withGeneratedPassword(toManagedUser(response), response.generatedPassword)
    },
    update: async (id, input) => toManagedUser(await ordersV2Api.updateCoordinator(id, input)),
    resetPassword: (id) => ordersV2Api.resetCoordinatorPassword(id),
    deactivate: async (id) => toManagedUser(await ordersV2Api.deactivateCoordinator(id)),
  },
}

export const ordersV2SubcontractorsPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-coordinator-subcontractors-page',
  baseTestId: 'orders-v2-subcontractor',
  titleKey: 'ordersV2.personnel.subcontractors.title',
  addKey: 'ordersV2.personnel.subcontractors.add',
  emptyKey: 'ordersV2.personnel.subcontractors.empty',
  tablePersonKey: 'ordersV2.personnel.subcontractors.table.subcontractor',
  operations: {
    list: async () => (await ordersV2Api.listSubcontractors(true)).map(toSubcontractor),
    create: async (input) => {
      const response = await ordersV2Api.createSubcontractor(input)
      return withGeneratedPassword(toSubcontractor(response), response.generatedPassword)
    },
    update: async (id, input) => toSubcontractor(await ordersV2Api.updateSubcontractor(id, input)),
    resetPassword: (id) => ordersV2Api.resetSubcontractorPassword(id),
    deactivate: async (id) => toSubcontractor(await ordersV2Api.deactivateSubcontractor(id)),
  },
}

export const ordersV2CoordinatorWorkersPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-coordinator-workers-page',
  baseTestId: 'orders-v2-worker',
  titleKey: 'ordersV2.personnel.workers.title',
  addKey: 'ordersV2.personnel.workers.add',
  emptyKey: 'ordersV2.personnel.workers.empty',
  tablePersonKey: 'ordersV2.personnel.workers.table.worker',
  operations: {
    list: async () => (await ordersV2Api.listWorkers({ includeInactive: true })).map(toWorker),
    create: async (input) => {
      const response = await ordersV2Api.createWorker(input)
      return withGeneratedPassword(toWorker(response), response.generatedPassword)
    },
    update: async (id, input) => toWorker(await ordersV2Api.updateWorker(id, input)),
    resetPassword: (id) => ordersV2Api.resetWorkerPassword(id),
    deactivate: async (id) => toWorker(await ordersV2Api.deactivateWorker(id)),
  },
}

export const ordersV2SubcontractorWorkersPersonnelConfig: OrdersV2PersonnelDirectoryConfig = {
  pageTestId: 'orders-v2-subcontractor-workers-page',
  baseTestId: 'orders-v2-worker',
  titleKey: 'ordersV2.personnel.workers.title',
  addKey: 'ordersV2.personnel.workers.add',
  emptyKey: 'ordersV2.personnel.workers.empty',
  tablePersonKey: 'ordersV2.personnel.workers.table.worker',
  operations: {
    list: async () => (await ordersV2Api.listOwnWorkers(true)).map(toWorker),
    create: async (input) => {
      const response = await ordersV2Api.createOwnWorker(input)
      return withGeneratedPassword(toWorker(response), response.generatedPassword)
    },
    update: async (id, input) => toWorker(await ordersV2Api.updateOwnWorker(id, input)),
    resetPassword: (id) => ordersV2Api.resetOwnWorkerPassword(id),
    deactivate: async (id) => toWorker(await ordersV2Api.deactivateOwnWorker(id)),
  },
}
