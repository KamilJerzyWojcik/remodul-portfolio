import type { ClientPartnershipListItem } from '../client/clientPartnershipsApi'
import * as clientPartnershipsApi from '../client/clientPartnershipsApi'

export async function loadClientPartnerships(): Promise<ClientPartnershipListItem[]> {
  return clientPartnershipsApi.listPartnerships()
}

export function hasOrderCreationCapability(partnerships: ClientPartnershipListItem[]): boolean {
  return partnerships.some((partnership) => partnership.orderCreationAllowed)
}
