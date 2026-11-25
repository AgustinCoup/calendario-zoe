import { describe, it, expect } from 'vitest'
import { dueLabel, proximity } from './proximity'

const TODAY = '2026-11-24'

describe('proximity', () => {
  it('is 1 for a past date and for today', () => {
    expect(proximity('2026-11-24', TODAY, true)).toBe(1)
    expect(proximity('2026-11-23', TODAY, true)).toBe(1)
    expect(proximity('1999-01-01', TODAY, true)).toBe(1)
  })

  it('hits the agreed values: tomorrow 0.75, one week 0.35', () => {
    expect(proximity('2026-11-25', TODAY, true)).toBeCloseTo(0.75)
    expect(proximity('2026-12-01', TODAY, true)).toBeCloseTo(0.35)
  })

  it('is 0 from 21 days on', () => {
    expect(proximity('2026-12-15', TODAY, true)).toBe(0)
    expect(proximity('2027-06-01', TODAY, true)).toBe(0)
    expect(proximity('2026-12-14', TODAY, true)).toBeGreaterThan(0)
  })

  it('never grows with distance', () => {
    let previous = 2
    for (let d = 0; d <= 40; d++) {
      const key = new Date(2026, 10, 24 + d)
      const k = `${key.getFullYear()}-${String(key.getMonth() + 1).padStart(2, '0')}-${String(key.getDate()).padStart(2, '0')}`
      const p = proximity(k, TODAY, true)
      expect(p, `+${d}`).toBeLessThanOrEqual(previous)
      previous = p
    }
  })

  it('is 0 when nothing is left to do', () => {
    expect(proximity(TODAY, TODAY, false)).toBe(0)
    expect(proximity('2026-11-01', TODAY, false)).toBe(0)
  })

  it('counts calendar days across a month end, a year end and a leap day', () => {
    expect(proximity('2026-12-01', '2026-11-30', true)).toBeCloseTo(0.75)
    expect(proximity('2027-01-01', '2026-12-31', true)).toBeCloseTo(0.75)
    expect(proximity('2028-02-29', '2028-02-28', true)).toBeCloseTo(0.75)
    // 7 days across the leap day
    expect(proximity('2028-03-04', '2028-02-26', true)).toBeCloseTo(0.35)
  })

  it('counts a daylight-saving change as one day, not 23 or 25 hours', () => {
    // Europe/US clocks change on these dates; calendar days stay whole.
    expect(proximity('2026-03-30', '2026-03-29', true)).toBeCloseTo(0.75)
    expect(proximity('2026-10-26', '2026-10-25', true)).toBeCloseTo(0.75)
  })
})

describe('dueLabel', () => {
  it.each([
    ['2026-11-20', 'vencida'],
    ['2026-11-23', 'vencida'],
    ['2026-11-24', 'vence hoy'],
    ['2026-11-25', 'vence mañana'],
    ['2026-11-26', 'vence en 2 días'],
    ['2026-12-14', 'vence en 20 días'],
  ])('%s -> %s', (key, label) => expect(dueLabel(key, TODAY)).toBe(label))
})
