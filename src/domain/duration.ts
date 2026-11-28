/** Spec tanda 3 §3: a task lasts any whole number of minutes, from 5 up to a full day. */
export const DURATION_MIN_MIN = 5
export const DURATION_MAX_MIN = 24 * 60
/** TEMPORARY drag/resize step of the week views; Task 37 replaces it with per-view steps. Not a data rule. */
export const DURATION_STEP_MIN = 15

const MINUTES_PER_HOUR = 60

/** Minutes since midnight of a strict `HH:MM`. */
export const toMinutes = (hhmm: string): number => {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return hours * MINUTES_PER_HOUR + minutes
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** `HH:MM` of a minute count since midnight (24:00 for a whole day). */
export const formatMinutes = (minutes: number): string =>
  `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`

/** The `HH:MM` a task starting at `start` ends at; a day ends at "24:00". */
export function endTimeOf(start: string, durationMin: number): string {
  return formatMinutes(toMinutes(start) + durationMin)
}

/**
 * A duration the document accepts: a whole number of minutes, at least 5, ending no later than 24:00 for a task
 * starting at `startMin`. A start with less than 5 minutes left still gets 5; the caller moves such a start back
 * (see `latestStartMin`).
 */
export const clampDuration = (startMin: number, durationMin: number): number =>
  Math.max(DURATION_MIN_MIN, Math.min(Math.round(durationMin), DURATION_MAX_MIN - startMin))

/** The latest start that still leaves the minimum duration before 24:00 (23:55). */
export const latestStartMin = DURATION_MAX_MIN - DURATION_MIN_MIN

/** Strict `HH:MM` that is a real time of day (00:00-23:59). */
export const isStrictStart = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/** "45 min", "1 h", "1 h 30 min". */
export function formatDuration(durationMin: number): string {
  const hours = Math.floor(durationMin / MINUTES_PER_HOUR)
  const minutes = durationMin % MINUTES_PER_HOUR
  return [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : ''].filter(Boolean).join(' ')
}
