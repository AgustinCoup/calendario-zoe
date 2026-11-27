import { describe, expect, it } from 'vitest'
import { mondayOf, shiftDays, weeksFrom } from './dates'

describe('weeksFrom', () => {
  it('starts on the Monday of the week that contains the anchor', () => {
    const [week] = weeksFrom('2026-11-25', 1) // a Wednesday
    expect(week).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'])
  })

  it('keeps a Monday and a Sunday in their own week', () => {
    expect(weeksFrom('2026-11-23', 1)[0][0]).toBe('2026-11-23')
    expect(weeksFrom('2026-11-29', 1)[0][0]).toBe('2026-11-23')
  })

  it.each([1, 2, 3] as const)('returns %i consecutive rows of 7', (count) => {
    const rows = weeksFrom('2026-11-25', count)
    expect(rows).toHaveLength(count)
    expect(rows.every((r) => r.length === 7)).toBe(true)
    expect(rows[count - 1][6]).toBe(shiftDays('2026-11-29', 7 * (count - 1)))
  })

  it('rolls over months and years', () => {
    expect(weeksFrom('2026-12-30', 2).flat().slice(5, 9)).toEqual(['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
  })

  it('is not moved by the clock changes of 2026-03-29 and 2026-10-25', () => {
    expect(weeksFrom('2026-03-29', 1)[0][0]).toBe('2026-03-23')
    expect(weeksFrom('2026-10-25', 1)[0].at(-1)).toBe('2026-10-25')
    expect(mondayOf('2026-10-26')).toBe('2026-10-26')
  })
})
