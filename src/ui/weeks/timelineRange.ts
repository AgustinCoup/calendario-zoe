import { DURATION_MAX_MIN, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import type { TimelineFit } from '../../prefs/viewPref'
import { DEFAULT_DURATION_MIN } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'

/** Spec §6.5: Fit pads the tasks with an hour each side... */
export const FIT_MARGIN_MIN = 60
/** ...and never shows less than six hours. */
export const FIT_MIN_WINDOW_MIN = 360
const HOUR_MIN = 60

const floorHour = (minutes: number) => Math.floor(minutes / HOUR_MIN) * HOUR_MIN
const ceilHour = (minutes: number) => Math.ceil(minutes / HOUR_MIN) * HOUR_MIN
const clampDay = (minutes: number) => Math.max(0, Math.min(DURATION_MAX_MIN, minutes))

/**
 * The hours the timed tasks of ALL the visible weeks need (one range for the whole view), never hiding a task.
 * Order: (1) first start floored and last end ceiled to whole hours; (2) FIT_MARGIN_MIN added each side and the
 * result kept inside 00:00-24:00; (3) if that is shorter than FIT_MIN_WINDOW_MIN, a window of that length centred
 * on the rounded tasks, its start floored to a whole hour, shifted (never shrunk) to stay inside the day. Every
 * bound is a whole hour, so every view step (5/15/60) has the range ends on its grid. No timed task: `fixed`.
 * A start without an end lasts DEFAULT_DURATION_MIN, cut at 24:00.
 */
export function fitRange(timed: readonly Item[], fixed: TimelineRange): TimelineRange {
  const spans = timed.flatMap((item) => {
    if (!item.start) return []
    const start = toMinutes(item.start)
    return [{ start, end: Math.min(DURATION_MAX_MIN, start + (item.durationMin ?? DEFAULT_DURATION_MIN)) }]
  })
  if (spans.length === 0) return fixed
  const first = floorHour(Math.min(...spans.map((s) => s.start)))
  const last = ceilHour(Math.max(...spans.map((s) => s.end)))
  const startMin = clampDay(first - FIT_MARGIN_MIN)
  const endMin = clampDay(last + FIT_MARGIN_MIN)
  if (endMin - startMin >= FIT_MIN_WINDOW_MIN) return { startMin, endMin }
  const centred = floorHour((first + last) / 2 - FIT_MIN_WINDOW_MIN / 2)
  const windowStart = Math.max(0, Math.min(DURATION_MAX_MIN - FIT_MIN_WINDOW_MIN, centred))
  return { startMin: windowStart, endMin: windowStart + FIT_MIN_WINDOW_MIN }
}

/** The smallest range that holds both. */
export const unionRange = (a: TimelineRange, b: TimelineRange): TimelineRange => ({
  startMin: Math.min(a.startMin, b.startMin),
  endMin: Math.max(a.endMin, b.endMin),
})

/**
 * The range the week views draw: the Fixed preset, or the fitted one. While a drag (pointer or keyboard) is
 * active in Fit, the range opens to the union with the preset so the task can land at any of those hours.
 */
export function activeRange(timed: readonly Item[], fixed: TimelineRange, fit: TimelineFit, isDragging: boolean): TimelineRange {
  if (fit === 'fixed') return fixed
  const fitted = fitRange(timed, fixed)
  return isDragging ? unionRange(fitted, fixed) : fitted
}
