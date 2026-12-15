export type ForemanTaskListItem = {
  orderId: string
  orderNumber: string
  orderType: string
  executionDate: string
  location: string
}

export type ForemanTaskDetail = {
  orderId: string
  orderNumber: string
  orderType: string
  executionDate: string
  location: string
  partnerName?: string | null
  partnerPhone?: string | null
}
