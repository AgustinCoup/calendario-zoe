import { clampDuration, DURATION_MIN_MIN, formatMinutes, latestStartMin } from '../domain/duration'
import { shiftDays } from '../domain/dates'
import type { DateKey } from '../domain/types'
import { linearScale, unscaleAt } from '../ui/weeks/elasticScale'
import type { ElasticScale } from '../ui/weeks/elasticScale'
import { SHIFT_STEP_MIN, snapToStep, stepFrom } from './dragStep'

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

/** Keeps a start inside the range, at least one step before its end (a pointer drop: always on the grid). */
const intoRange = (minutes: number, range: TimeRange, step: number): number =>
  Math.min(range.endMin - step, Math.max(range.startMin, minutes))

/**
 * The hour a day change (left/right) keeps: the same one when it is inside the range (up to the latest start that
 * leaves 5 minutes, 23:55), else the range edge the task is pinned to (start, or end minus one step).
 */
function dayChangeMinutes(minutes: number, range: TimeRange, step: number): number {
  if (minutes < range.startMin) return range.startMin
  if (minutes >= range.endMin) return range.endMin - step
  return Math.min(minutes, range.endMin - DURATION_MIN_MIN, latestStartMin)
}

/**
 * The start a pointer released at `pointerY` stands for, on a timeline whose element is `cellRect`: the minute the
 * row's `scale` draws there (spec §6.4), rounded to the view's step on the clock grid (spec §6.6) and kept inside
 * the range, so a task never starts at or after its end. Range ends are whole hours, so they sit on every grid.
 */
export function resolveTimeDrop(
  pointerY: number,
  cellRect: { top: number; height: number },
  range: TimeRange,
  step: number,
  scale: ElasticScale = linearScale(range),
): { start: string } {
  const fraction = cellRect.height > 0 ? (pointerY - cellRect.top) / cellRect.height : 0
  return { start: formatMinutes(intoRange(snapToStep(unscaleAt(scale, fraction), step), range, step)) }
}

/**
 * One keyboard step in the weeks (spec 11.8 of tanda 2, §6.6 of tanda 3). Left and right change the day keeping
 * the hour (an off-grid 10:07 stays 10:07: only what the arrows move is rounded). Up and down move one view step
 * along the clock grid, Shift one hour along the hour grid; an off-grid start first aligns in that direction
 * (`stepFrom`). Past the range end the task enters the next day at the range start; before the range start, the
 * previous day at the range end minus one step. From "all day" the first up or down lands on the range start.
 */
export function stepCursor(cursor: TimeCursor, code: string, isShift: boolean, range: TimeRange, step: number): TimeCursor {
  if (code === 'ArrowLeft' || code === 'ArrowRight') {
    const date = shiftDays(cursor.date, code === 'ArrowRight' ? 1 : -1)
    return { date, minutes: cursor.minutes === null ? null : dayChangeMinutes(cursor.minutes, range, step) }
  }
  if (cursor.minutes === null) return { date: cursor.date, minutes: range.startMin }
  // A task outside the visible hours (00:00-05:45 on the "day" range) steps from the nearest range edge: down from
  // before the start goes later. Inside, nothing is clamped first, so the grid point it aligns to is never skipped.
  const here = Math.max(range.startMin, Math.min(range.endMin, cursor.minutes))
  const next = stepFrom(here, isShift ? SHIFT_STEP_MIN : step, code === 'ArrowDown' ? 1 : -1)
  if (next >= range.endMin) return { date: shiftDays(cursor.date, 1), minutes: range.startMin }
  if (next < range.startMin) return { date: shiftDays(cursor.date, -1), minutes: range.endMin - step }
  return { date: cursor.date, minutes: next }
}
