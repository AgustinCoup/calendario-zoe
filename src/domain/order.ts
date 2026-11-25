import type { Item } from './types'

function compare(a: Item, b: Item): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  if (a.start !== b.start) {
    if (!a.start) return 1
    if (!b.start) return -1
    return a.start < b.start ? -1 : 1
  }
  // Without an order a task goes after the ordered ones (a total order, unlike mixing order and createdAt).
  const [orderA, orderB] = [a.order ?? Infinity, b.order ?? Infinity]
  if (orderA !== orderB) return orderA - orderB
  return a.createdAt - b.createdAt
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort(compare)
}
