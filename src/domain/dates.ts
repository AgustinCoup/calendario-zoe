import type { DateKey } from './types'

const GRID_CELLS = 42

export const MIN_DATE_KEY: DateKey = '1900-01-01'
export const MAX_DATE_KEY: DateKey = '9999-12-31'

/** True for a real calendar day written YYYY-MM-DD with a year in 1900-9999. */
export function isRealDateKey(key: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return false
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (y < 1900) return false
  // setUTCFullYear avoids Date.UTC's two-digit-year mapping (0024 -> 1924).
  const date = new Date(0)
  date.setUTCFullYear(y, m - 1, d)
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

const pad = (n: number): string => String(n).padStart(2, '0')

export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local-midnight Date for a YYYY-MM-DD key (never parsed as UTC). */
export function parseDateKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(0)
  date.setFullYear(y, m - 1, d)
  date.setHours(0, 0, 0, 0)
  return date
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

/** `dayOfMonth` in `month` shifted by `delta` months, clamped to that month's length (31 + Nov = 30 Nov). */
export function sameDayInShiftedMonth(
  month: { year: number; monthIndex: number },
  delta: number,
  dayOfMonth: number,
): DateKey {
  const target = shiftMonth(month, delta)
  const lastDay = new Date(target.year, target.monthIndex + 1, 0).getDate()
  return toDateKey(new Date(target.year, target.monthIndex, Math.min(dayOfMonth, lastDay)))
}

const DAYS_PER_WEEK = 7

/** `key` moved by `delta` calendar days (local dates: a clock change never shifts the result). */
export function shiftDays(key: DateKey, delta: number): DateKey {
  const d = parseDateKey(key)
  return toDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta))
}

/** The Monday on or before `key`. */
export function mondayOf(key: DateKey): DateKey {
  return shiftDays(key, -((parseDateKey(key).getDay() + 6) % DAYS_PER_WEEK))
}

/** `count` Monday-to-Sunday rows; the first is the week that contains `anchor`. */
export function weeksFrom(anchor: DateKey, count: 1 | 2 | 3): DateKey[][] {
  const first = mondayOf(anchor)
  return Array.from({ length: count }, (_, w) =>
    Array.from({ length: DAYS_PER_WEEK }, (_, d) => shiftDays(first, w * DAYS_PER_WEEK + d)),
  )
}
