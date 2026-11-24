import { describe, it, expect } from 'vitest'
import { monthGrid, isInMonth, toDateKey, todayKey, shiftMonth } from './dates'

describe('dates', () => {
  it('monthGrid(2026, 10) has 42 cells starting on Monday 2026-10-26', () => {
    const g = monthGrid(2026, 10)
    expect(g).toHaveLength(42)
    expect(g[0]).toBe('2026-10-26')
    expect(g).toContain('2026-11-30')
  })
  it('monthGrid includes leap day', () => {
    expect(monthGrid(2024, 1)).toContain('2024-02-29')
  })
  it('todayKey uses local date parts', () => {
    expect(todayKey(new Date(2026, 10, 24, 23, 30))).toBe('2026-11-24')
  })
  it('toDateKey uses local date parts near midnight', () => {
    expect(toDateKey(new Date(2026, 2, 29, 0, 30))).toBe('2026-03-29')
  })
  it('shiftMonth rolls over the year', () => {
    expect(shiftMonth({ year: 2026, monthIndex: 11 }, 1)).toEqual({ year: 2027, monthIndex: 0 })
    expect(shiftMonth({ year: 2026, monthIndex: 0 }, -1)).toEqual({ year: 2025, monthIndex: 11 })
  })
  it('isInMonth checks the month of the key', () => {
    expect(isInMonth('2026-11-30', 2026, 10)).toBe(true)
    expect(isInMonth('2026-10-26', 2026, 10)).toBe(false)
  })
})
