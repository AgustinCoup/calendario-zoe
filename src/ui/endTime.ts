import { DURATION_MAX_MIN, DURATION_MIN_MIN, formatMinutes, toMinutes } from '../domain/duration'

export const MIDNIGHT_HINT = '00:00 = medianoche'
export const END_NEEDS_START_ERROR = 'La hora de fin necesita una hora de inicio.'
export const END_BEFORE_START_ERROR = 'La hora de fin debe ser posterior al inicio.'
export const END_TOO_SHORT_ERROR = `La tarea dura al menos ${DURATION_MIN_MIN} minutos.`

/** `HH:MM` of a minute count for the end field: a task ending at 24:00 shows "00:00" (midnight). */
const endFieldFromMinutes = (minutes: number): string => (minutes >= DURATION_MAX_MIN ? '00:00' : formatMinutes(minutes))

/** Minutes since midnight of an end value; "00:00" means the end of the day (1440). */
const endMinutesOf = (end: string): number => (end === '00:00' ? DURATION_MAX_MIN : toMinutes(end))

/** The value of the end field for a task starting at `start` and lasting `durationMin` minutes. */
export const endFieldOf = (start: string, durationMin: number): string => endFieldFromMinutes(toMinutes(start) + durationMin)

/** Minutes between two `HH:MM` values ("00:00" as end = midnight), or null when the end is not after the start. */
export function durationFromEnd(start: string, end: string): number | null {
  const minutes = endMinutesOf(end) - toMinutes(start)
  return minutes > 0 ? minutes : null
}

/** The end that keeps the duration when the start moves from `oldStart` to `newStart`, capped at midnight. */
export function shiftEnd(oldStart: string, newStart: string, end: string): string {
  const duration = durationFromEnd(oldStart, end)
  if (duration === null || !newStart) return end
  return endFieldFromMinutes(Math.min(toMinutes(newStart) + duration, DURATION_MAX_MIN))
}

/** The Spanish error of an end time, or null when it is empty or valid. "No start" is shown on the start field. */
export function endError(start: string, end: string): string | null {
  if (!end) return null
  if (!start) return END_NEEDS_START_ERROR
  const duration = durationFromEnd(start, end)
  if (duration === null) return END_BEFORE_START_ERROR
  return duration < DURATION_MIN_MIN ? END_TOO_SHORT_ERROR : null
}
