import {
  readPayloadGuid,
  readPayloadGuidList,
  readPayloadString,
  readPayloadStringList,
} from './detailsPayloadReaders'

describe('detailsPayloadReaders', () => {
  test('reads guid and string values from payload', () => {
    const payload = {
      foremanWorkerId: 'worker-1',
      foremanName: '  Jan Monter  ',
    }

    expect(readPayloadGuid(payload, 'foremanWorkerId')).toBe('worker-1')
    expect(readPayloadString(payload, 'foremanName')).toBe('Jan Monter')
  })

  test('reads guid and string arrays from payload and ignores invalid values', () => {
    const payload = {
      workerIds: ['worker-1', 2, 'worker-2', null],
      workerNames: [' Jan Monter ', '', ' Ola Monter ', 4],
    }

    expect(readPayloadGuidList(payload, 'workerIds')).toEqual(['worker-1', 'worker-2'])
    expect(readPayloadStringList(payload, 'workerNames')).toEqual(['Jan Monter', 'Ola Monter'])
  })

  test('returns empty values for null payload or incompatible shape', () => {
    expect(readPayloadGuid(null, 'missing')).toBe('')
    expect(readPayloadGuidList(null, 'missing')).toEqual([])
    expect(readPayloadString({ note: 42 }, 'note')).toBe('')
    expect(readPayloadStringList({ workerNames: 'Jan' }, 'workerNames')).toEqual([])
  })
})
