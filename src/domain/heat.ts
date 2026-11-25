import type { Item } from './types'

/** Every pending task weighs the same (the colour of a cell comes from the folders, not from a task weight). */
const TASK_WEIGHT = 1

const HEAT_SATURATION = 3.4

export function heatOf(items: Item[]): number {
  const load = items.reduce((sum, i) => (i.done ? sum : sum + TASK_WEIGHT), 0)
  return Math.min(1, load / HEAT_SATURATION)
}

/**
 * Share of the proximity (0..1) added to the load heat. A saturating sum, not a max: the load
 * still counts when a date is close, and a lone low task due today reaches a clearly warm 0.5+
 * without being as red as a full day.
 */
export const PROXIMITY_HEAT_SHARE = 0.5

/** Load heat reddened by how close the date is; monotonic in both arguments, capped at 1. */
export function effectiveHeat(heat: number, proximity: number): number {
  return Math.min(1, heat + proximity * PROXIMITY_HEAT_SHARE)
}
