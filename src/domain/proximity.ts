import { differenceInCalendarDays } from 'date-fns'
import { parseDateKey } from './dates'
import type { DateKey } from './types'

/**
 * Anchors of the curve: [days until the date, proximity]. Between two anchors the value is
 * interpolated linearly, so it falls fast over the first days and slowly over the last weeks.
 * Past dates count as today (1); from the last anchor on it is 0.
 */
const CURVE: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0.75],
  [7, 0.35],
  [21, 0],
]

/** How close a date is, 0..1, for a day that still has open work; 0 when it has none (done or empty). */
export function proximity(dateKey: DateKey, today: DateKey, hasOpenItems: boolean): number {
  if (!hasOpenItems) return 0
  const days = daysUntil(dateKey, today)
  if (days <= CURVE[0][0]) return CURVE[0][1]
  for (let i = 1; i < CURVE.length; i++) {
    const [d1, p1] = CURVE[i]
    if (days > d1) continue
    const [d0, p0] = CURVE[i - 1]
    return p0 + ((p1 - p0) * (days - d0)) / (d1 - d0)
  }
  return 0
}

/** Calendar days from `today` to `dateKey` (negative when past); whole days even across a clock change. */
const daysUntil = (dateKey: DateKey, today: DateKey): number =>
  differenceInCalendarDays(parseDateKey(dateKey), parseDateKey(today))

/** The proximity in words, for the cell's accessible name (colour must not be the only signal). */
export function dueLabel(dateKey: DateKey, today: DateKey): string {
  const days = daysUntil(dateKey, today)
  if (days < 0) return 'vencida'
  if (days === 0) return 'vence hoy'
  if (days === 1) return 'vence mañana'
  return `vence en ${days} días`
}
