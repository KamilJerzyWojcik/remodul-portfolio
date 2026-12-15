import { describe, expect, it } from 'vitest'
import {
  contractDetailsPath,
  contractListPath,
  dashboardPath,
  isCompanyRole,
} from './returnPaths'

describe('returnPaths', () => {
  it('recognizes supported company roles', () => {
    expect(isCompanyRole('Client')).toBe(true)
    expect(isCompanyRole('Contractor')).toBe(true)
    expect(isCompanyRole('Admin')).toBe(false)
    expect(isCompanyRole(undefined)).toBe(false)
    expect(isCompanyRole(null)).toBe(false)
  })

  it('maps dashboard paths by role', () => {
    expect(dashboardPath('Client')).toBe('/client')
    expect(dashboardPath('Contractor')).toBe('/contractor')
  })

  it('maps list paths by role and resource', () => {
    expect(contractListPath('Client')).toBe('/client/partnerships')
    expect(contractListPath('Contractor')).toBe('/contractor/partnerships')
  })

  it('builds details paths by role', () => {
    expect(contractDetailsPath('Client', 'contract-1')).toBe('/client/contracts/contract-1')
    expect(contractDetailsPath('Contractor', 'contract-2')).toBe('/contractor/contracts/contract-2')
  })
})
