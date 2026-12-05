import { DURATION_MAX_MIN, DURATION_MIN_MIN } from '../domain/duration'

/**
 * Spec §6.6: the drop and stretch precision is fixed per view (1, 2 or 3 week rows), whatever the height of the
 * hours. It is a gesture rule, not a data rule: stored minutes may be anything (10:07, 37 min).
 */
export const DRAG_STEP_MIN: Readonly<Record<1 | 2 | 3, number>> = { 1: 5, 2: 15, 3: 60 }
/** Where no week view names a step (the month, hand-built drop data): the two-week step. */
export const DEFAULT_DRAG_STEP_MIN = DRAG_STEP_MIN[2]
/** Shift+up/down moves along the hour grid in every view. */
export const SHIFT_STEP_MIN = 60

/** The nearest point of the absolute clock grid (multiples of `step` since midnight). */
export const snapToStep = (minutes: number, step: number): number => Math.round(minutes / step) * step

/**
 * One keyboard step along the clock grid: off the grid it first aligns to the nearest grid point in that direction
 * (10:07 with 5 -> 10:10 down, 10:05 up); on the grid it moves a whole step.
 */
export function stepFrom(minutes: number, step: number, direction: 1 | -1): number {
  if (minutes % step !== 0) return (direction === 1 ? Math.ceil(minutes / step) : Math.floor(minutes / step)) * step
  return minutes + direction * step
}

/**
 * Where a stretched task ends: on the grid, at least the first grid point that leaves the 5-minute minimum after
 * `startMin`, at most 24:00 (a multiple of every step). A start after 23:55 has no such point: callers do not
 * stretch it.
 */
export function snapEnd(startMin: number, rawEndMin: number, step: number): number {
  const earliest = Math.ceil((startMin + DURATION_MIN_MIN) / step) * step
  return Math.min(DURATION_MAX_MIN, Math.max(earliest, snapToStep(rawEndMin, step)))
}
