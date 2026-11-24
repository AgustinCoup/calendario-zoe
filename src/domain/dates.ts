import type { DateKey } from './types'

const GRID_CELLS = 42

const pad = (n: number): string => String(n).padStart(2, '0')

export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now)
}

/** 42 keys, starting on the Monday on/before the 1st of the month. */
export function monthGrid(year: number, monthIndex: number): DateKey[] {
  const first = new Date(year, monthIndex, 1)
  const offset = (first.getDay() + 6) % 7 // Monday = 0
  return Array.from({ length: GRID_CELLS }, (_, i) =>
    toDateKey(new Date(year, monthIndex, 1 - offset + i)),
  )
}

export function isInMonth(key: DateKey, year: number, monthIndex: number): boolean {
  return key.startsWith(`${year}-${pad(monthIndex + 1)}-`)
}

export function shiftMonth(
  m: { year: number; monthIndex: number },
  delta: number,
): { year: number; monthIndex: number } {
  const total = m.year * 12 + m.monthIndex + delta
  return { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 }
}
