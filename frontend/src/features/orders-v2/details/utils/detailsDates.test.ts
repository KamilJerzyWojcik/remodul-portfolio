import { toDateOnly } from './detailsDates'

describe('detailsDates', () => {
  test('toDateOnly normalizes valid ISO date to local midnight', () => {
    const value = toDateOnly('2026-03-15')

    expect(Number.isNaN(value.getTime())).toBe(false)
    expect(value.getFullYear()).toBe(2026)
    expect(value.getMonth()).toBe(2)
    expect(value.getDate()).toBe(15)
    expect(value.getHours()).toBe(0)
    expect(value.getMinutes()).toBe(0)
    expect(value.getSeconds()).toBe(0)
    expect(value.getMilliseconds()).toBe(0)
  })

  test('toDateOnly returns epoch for invalid input', () => {
    expect(toDateOnly('not-a-date').getTime()).toBe(new Date(0).getTime())
  })
})
