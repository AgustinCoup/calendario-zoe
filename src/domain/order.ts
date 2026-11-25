import type { Action } from '../state/itemsReducer'
import type { DateKey, Item } from './types'

/** Timed first (by start, ties by createdAt), then untimed by manual order; done tasks sink inside their own group. */
function compare(a: Item, b: Item): number {
  if (Boolean(a.start) !== Boolean(b.start)) return a.start ? -1 : 1
  if (a.done !== b.done) return a.done ? 1 : -1
  if (a.start && b.start && a.start !== b.start) return a.start < b.start ? -1 : 1
  // Without an order a task goes after the ordered ones (a total order, unlike mixing order and createdAt).
  const [orderA, orderB] = [a.order ?? Infinity, b.order ?? Infinity]
  if (orderA !== orderB) return orderA - orderB
  return a.createdAt - b.createdAt
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort(compare)
}

/** The tasks a manual order applies to: those of `date` (the undated group when null) without a start time. */
export const untimedOf = (items: readonly Item[], date: DateKey | null): Item[] =>
  sortItems(items.filter((i) => i.date === date && !i.start))

/**
 * Moves `movedId` before `beforeId` (the end of the day when null) among the untimed tasks of a day and returns the
 * dense renumbering, or null when nothing would change. Timed and finished tasks are neither moved nor references.
 */
export function reorderInDay(
  items: readonly Item[],
  date: DateKey | null,
  movedId: string,
  beforeId: string | null,
): Action | null {
  const day = untimedOf(items, date)
  const moved = day.find((i) => i.id === movedId)
  if (!moved || moved.done) return null
  const before = beforeId === null ? null : day.find((i) => i.id === beforeId)
  if (before === undefined || before?.done || before?.id === movedId) return null
  const rest = day.filter((i) => i.id !== movedId)
  // The end of the day is the end of the pending tasks: finished ones sink below it anyway.
  const at = before ? rest.indexOf(before) : rest.filter((i) => !i.done).length
  const ids = [...rest.slice(0, at), moved, ...rest.slice(at)].map((i) => i.id)
  return ids.every((id, i) => id === day[i].id) ? null : { type: 'reorder', ids }
}
