/** Spec §5: a task lasts a whole number of 15-minute steps, from one step up to a full day. */
export const DURATION_STEP_MIN = 15
export const DURATION_MAX_MIN = 24 * 60

const MINUTES_PER_HOUR = 60

/** Minutes since midnight of a strict `HH:MM`. */
export const toMinutes = (hhmm: string): number => {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return hours * MINUTES_PER_HOUR + minutes
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** The `HH:MM` a task starting at `start` ends at; a day ends at "24:00". */
export function endTimeOf(start: string, durationMin: number): string {
  const end = toMinutes(start) + durationMin
  return `${pad(Math.floor(end / MINUTES_PER_HOUR))}:${pad(end % MINUTES_PER_HOUR)}`
}

/** "45 min", "1 h", "1 h 30 min". */
export function formatDuration(durationMin: number): string {
  const hours = Math.floor(durationMin / MINUTES_PER_HOUR)
  const minutes = durationMin % MINUTES_PER_HOUR
  return [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : ''].filter(Boolean).join(' ')
}
