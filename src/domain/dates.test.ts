import { describe, it, expect } from 'vitest'
import { monthGrid, isInMonth, toDateKey, todayKey, shiftMonth, parseDateKey } from './dates'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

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

describe('parseDateKey', () => {
  const parts = (key: string) => {
    const d = parseDateKey(key)
    return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()]
  }
  it('keeps the local calendar day across month and year boundaries', () => {
    expect(parts('2026-10-31')).toEqual([2026, 10, 31, 0])
    expect(parts('2026-11-01')).toEqual([2026, 11, 1, 0])
    expect(parts('2025-12-31')).toEqual([2025, 12, 31, 0])
    expect(parts('2026-01-01')).toEqual([2026, 1, 1, 0])
  })
  it('handles the leap day', () => {
    expect(parts('2024-02-29')).toEqual([2024, 2, 29, 0])
  })
  it('gets the weekday right, formatted in Spanish', () => {
    const header = (key: string) => format(parseDateKey(key), "EEEE d 'de' MMMM", { locale: es })
    expect(header('2026-11-24')).toBe('martes 24 de noviembre')
    expect(header('2026-11-01')).toBe('domingo 1 de noviembre')
    expect(header('2024-02-29')).toBe('jueves 29 de febrero')
  })
})
