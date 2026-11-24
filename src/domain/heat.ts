import type { Item, Priority } from './types'

export const PRIORITY_WEIGHT: Record<Priority, number> = { high: 1.4, medium: 1, low: 0.7 }

const HEAT_SATURATION = 3.4

export function heatOf(items: Item[]): number {
  const load = items.reduce((sum, i) => (i.done ? sum : sum + PRIORITY_WEIGHT[i.priority]), 0)
  return Math.min(1, load / HEAT_SATURATION)
}
