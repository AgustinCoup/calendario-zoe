import type { Item, Priority } from './types'

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

function compare(a: Item, b: Item): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  if (a.priority !== b.priority) return RANK[a.priority] - RANK[b.priority]
  if (a.time !== b.time) {
    if (!a.time) return 1
    if (!b.time) return -1
    return a.time < b.time ? -1 : 1
  }
  return a.createdAt - b.createdAt
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort(compare)
}
