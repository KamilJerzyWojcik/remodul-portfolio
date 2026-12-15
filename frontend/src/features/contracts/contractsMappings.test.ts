import {
  contractHistoryTypeBadgeClass,
  contractHistoryTypeKey,
  contractHistoryWhatKey,
  contractRoleLabelKey,
  contractStatusLabelKey,
  dayNameKey,
} from './contractsMappings'

test('dayNameKey mapuje numer dnia tygodnia', () => {
  expect(dayNameKey(1)).toBe('days.monday')
  expect(dayNameKey(7)).toBe('days.sunday')
  expect(dayNameKey(0)).toBe('days.unknown')
})

test('contractStatusLabelKey mapuje status kontraktu', () => {
  expect(contractStatusLabelKey('Draft')).toBe('contract.status.draft')
  expect(contractStatusLabelKey('Waiting')).toBe('contract.status.waiting')
  expect(contractStatusLabelKey('Negotiation')).toBe('contract.status.waiting')
  expect(contractStatusLabelKey('Unknown')).toBe('Unknown')
})

test('contractRoleLabelKey mapuje role', () => {
  expect(contractRoleLabelKey('Client')).toBe('roles.client')
  expect(contractRoleLabelKey('Contractor')).toBe('roles.contractor')
  expect(contractRoleLabelKey('None')).toBe('roles.unknown')
})

test('contractHistoryWhatKey mapuje wpisy historii', () => {
  expect(contractHistoryWhatKey({ entryType: 'FieldChanged', field: 'LeadTimeDays' })).toBe('contract.fields.leadTime')
  expect(contractHistoryWhatKey({ entryType: 'ContractClosed', field: null })).toBe('contract.history.closed')
  expect(contractHistoryWhatKey({ entryType: 'Nope', field: null })).toBe('Nope')
})

test('contractHistoryTypeKey i badge mapuja typ karty historii', () => {
  expect(contractHistoryTypeKey('FieldChanged')).toBe('contract.history.types.renegotiation')
  expect(contractHistoryTypeBadgeClass('ContractAccepted')).toContain('sky')
})
