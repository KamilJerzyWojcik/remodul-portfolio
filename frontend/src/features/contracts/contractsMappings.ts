type HistoryLike = {
  entryType: string
  field?: string | null
}

export function dayNameKey(dayOfWeek: number): string {
  switch (dayOfWeek) {
    case 1:
      return 'days.monday'
    case 2:
      return 'days.tuesday'
    case 3:
      return 'days.wednesday'
    case 4:
      return 'days.thursday'
    case 5:
      return 'days.friday'
    case 6:
      return 'days.saturday'
    case 7:
      return 'days.sunday'
    default:
      return 'days.unknown'
  }
}

export function contractRoleLabelKey(role: string): string {
  if (role === 'Client') return 'roles.client'
  if (role === 'Contractor') return 'roles.contractor'
  return 'roles.unknown'
}

export function contractStatusLabelKey(status: string): string {
  if (status === 'Draft') return 'contract.status.draft'
  if (status === 'Waiting' || status === 'Negotiation') return 'contract.status.waiting'
  if (status === 'Active') return 'contract.status.active'
  if (status === 'Closed') return 'contract.status.closed'
  return status
}

export function contractHistoryWhatKey(entry: HistoryLike): string {
  if (entry.entryType === 'FieldChanged') {
    if (entry.field === 'LeadTimeDays') return 'contract.fields.leadTime'
    if (entry.field === 'TemplateDayOfWeek') return 'contract.fields.templateDay'
    if (entry.field === 'ArrivalFrom' || entry.field === 'ArrivalTo') return 'contract.fields.arrivalWindow'
    return entry.field ?? entry.entryType
  }

  if (entry.entryType === 'ContractCreated') return 'contract.history.created'
  if (entry.entryType === 'ContractAccepted') return 'contract.history.accepted'
  if (entry.entryType === 'ContractClosed') return 'contract.history.closed'
  if (entry.entryType === 'ContractRenegotiationRejected') return 'contract.history.rejected'
  return entry.entryType
}

export function contractHistoryTypeKey(entryType: string): string {
  if (entryType === 'FieldChanged') return 'contract.history.types.renegotiation'
  if (entryType === 'ContractCreated') return 'contract.history.types.created'
  if (entryType === 'ContractAccepted') return 'contract.history.types.accepted'
  if (entryType === 'ContractClosed') return 'contract.history.types.closed'
  if (entryType === 'ContractRenegotiationRejected') return 'contract.history.types.rejected'
  return entryType
}

export function contractHistoryTypeBadgeClass(entryType: string): string {
  if (entryType === 'FieldChanged') return 'border-primary/40 bg-primary/10 text-primary'
  if (entryType === 'ContractCreated') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
  if (entryType === 'ContractAccepted') return 'border-sky-500/40 bg-sky-500/10 text-sky-400'
  if (entryType === 'ContractClosed') return 'border-border bg-surface2 text-muted'
  if (entryType === 'ContractRenegotiationRejected') return 'border-amber-500/40 bg-amber-500/10 text-amber-400'
  return 'border-border bg-surface2 text-muted'
}
