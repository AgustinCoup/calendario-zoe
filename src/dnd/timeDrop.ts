import { clampDuration, DURATION_STEP_MIN, formatMinutes } from '../domain/duration'
import { shiftDays } from '../domain/dates'
import type { DateKey } from '../domain/types'

export { clampDuration, formatMinutes }

/** Wall-clock minutes since midnight: the visible part of a day's timeline. */
export interface TimeRange {
  startMin: number
  endMin: number
}

/** Where a drop sits: a day and a start (`null` = the all-day strip). */
export interface WeekTarget {
  date: DateKey
  start: string | null
}

/** The keyboard drag's position: a day and minutes since midnight (`null` = all day). */
export interface TimeCursor {
  date: DateKey
  minutes: number | null
}

const SHIFT_STEP_MIN = 60

/**
 * The start a pointer released at `pointerY` stands for, on a timeline whose full-height element is `cellRect`
 * (the rect already follows the scroll): snapped to 15 minutes and kept inside the range, so a task never starts
 * at or after the end of the day.
 */
export function resolveTimeDrop(pointerY: number, cellRect: { top: number; height: number }, range: TimeRange): { start: string } {
  const total = range.endMin - range.startMin
  const fraction = cellRect.height > 0 ? (pointerY - cellRect.top) / cellRect.height : 0
  const snapped = Math.round((range.startMin + fraction * total) / DURATION_STEP_MIN) * DURATION_STEP_MIN
  const clamped = Math.min(range.endMin - DURATION_STEP_MIN, Math.max(range.startMin, snapped))
  return { start: formatMinutes(clamped) }
}

/**
 * One keyboard step in the weeks (spec 11.8, ruling R5). Left and right change the day keeping the hour; up and
 * down move 15 minutes (Shift: 60). Past 24:00 the task enters the next day at the range start; before the range
 * start it enters the previous day at 23:45. From "all day" the first up or down lands on the range start.
 */
export function stepCursor(cursor: TimeCursor, code: string, isShift: boolean, range: TimeRange): TimeCursor {
  if (code === 'ArrowLeft' || code === 'ArrowRight') {
    const date = shiftDays(cursor.date, code === 'ArrowRight' ? 1 : -1)
    const minutes = cursor.minutes === null ? null : Math.min(range.endMin - DURATION_STEP_MIN, Math.max(range.startMin, cursor.minutes))
    return { date, minutes }
  }
  if (cursor.minutes === null) return { date: cursor.date, minutes: range.startMin }
  // A task outside the visible hours (00:00-05:45 on the "day" range) first comes into range: down must go later.
  const here = Math.min(range.endMin - DURATION_STEP_MIN, Math.max(range.startMin, cursor.minutes))
  const next = here + (code === 'ArrowDown' ? 1 : -1) * (isShift ? SHIFT_STEP_MIN : DURATION_STEP_MIN)
  if (next >= range.endMin) return { date: shiftDays(cursor.date, 1), minutes: range.startMin }
  if (next < range.startMin) return { date: shiftDays(cursor.date, -1), minutes: range.endMin - DURATION_STEP_MIN }
  return { date: cursor.date, minutes: next }
}
