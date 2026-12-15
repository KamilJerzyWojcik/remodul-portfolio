import { describe, expect, test } from 'vitest'
import {
  OFFLINE_USER_WRITE_REQUIRED_AREAS,
  offlineUserWriteContract,
} from './offlineUserWriteContract'

const EXPECTED_USER_WRITE_IDS = [
  'app-state.auth-snapshot',
  'app-state.language',
  'app-state.push-dismissal',
  'app-state.scroll-restore',
  'app-state.theme',
  'k1.start-work.required-photo',
  'k1.start-work.replacement-photo',
  'k1.start-work.submit',
  'k1.start-work.tags',
  'k2.during.cro-delegation',
  'k2.during.cro-photo',
  'k2.during.cro-quantity',
  'k2.during.finalization',
  'k2.during.note',
  'k2.during.object-delete-cancel-restore',
  'k2.during.object-extra-photo',
  'k2.during.object-identity',
  'k2.during.required-photo',
  'k3.after-work.photo',
  'k3.after-work.submit',
  'partner.review-decision',
  'partner.signed-protocol-upload',
  'service-worker.app-shell-cache-update-push',
  'warehouseman.receipt-slot-photo',
]

describe('offline user-write contract', () => {
  test('classifies every active PWA user-write surface', () => {
    expect(offlineUserWriteContract.map((entry) => entry.id).sort()).toEqual([...EXPECTED_USER_WRITE_IDS].sort())

    for (const area of OFFLINE_USER_WRITE_REQUIRED_AREAS) {
      expect(offlineUserWriteContract.some((entry) => entry.area === area)).toBe(true)
    }
  })

  test('requires behavioral coverage for every offline-capable business write', () => {
    const offlineCapableBusinessWrites = offlineUserWriteContract.filter((entry) => (
      entry.behavior === 'offline-sync'
    ))

    expect(offlineCapableBusinessWrites.length).toBeGreaterThan(0)
    for (const entry of offlineCapableBusinessWrites) {
      expect(entry.storage).not.toBe('none')
      expect(entry.sync).not.toBe('none')
      expect(entry.coverage.unit).not.toHaveLength(0)
    }
  })

  test('keeps browser proofs representative instead of duplicating every UI variation', () => {
    const browserProofAreas = new Set(
      offlineUserWriteContract
        .filter((entry) => entry.coverage.browser.length > 0)
        .map((entry) => entry.area),
    )

    expect(browserProofAreas).toEqual(new Set([
      'app-state',
      'k1-start-work',
      'k2-during',
      'k3-after-work',
      'service-worker',
      'warehouseman',
    ]))
  })

  test('documents online-only partner writes as explicit offline blockers', () => {
    const partnerWrites = offlineUserWriteContract.filter((entry) => entry.area === 'partner')

    expect(partnerWrites).toHaveLength(2)
    expect(partnerWrites.every((entry) => entry.behavior === 'offline-blocked')).toBe(true)
    expect(partnerWrites.every((entry) => entry.storage === 'none')).toBe(true)
    expect(partnerWrites.every((entry) => entry.sync === 'none')).toBe(true)
    expect(partnerWrites.every((entry) => entry.coverage.unit.length > 0)).toBe(true)
  })
})
