import { isRealDateKey } from '../domain/dates'
import type { DateKey, Item, Priority } from '../domain/types'
import type { Action } from '../state/itemsReducer'

const DAY_PREFIX = 'day:'
const PRIORITY_PREFIX = 'priority:'
const PRIORITIES: readonly Priority[] = ['high', 'medium', 'low']

export const TRAY_DROP_ID = 'tray'
export const dayDropId = (key: DateKey): string => `${DAY_PREFIX}${key}`
export const priorityDropId = (priority: Priority): string => `${PRIORITY_PREFIX}${priority}`

/** True while the id belongs to a priority group of the open day panel. */
export const isPriorityDropId = (id: string): boolean => id.startsWith(PRIORITY_PREFIX)

/** The action a drop of `item` on the target `overId` stands for, or null when nothing should change. */
export function resolveDrop(overId: string, item: Item): Action | null {
  if (overId === TRAY_DROP_ID) {
    return item.date === null ? null : { type: 'moveTo', id: item.id, date: null }
  }
  if (overId.startsWith(DAY_PREFIX)) {
    const date = overId.slice(DAY_PREFIX.length)
    if (!isRealDateKey(date) || date === item.date) return null
    return { type: 'moveTo', id: item.id, date }
  }
  if (overId.startsWith(PRIORITY_PREFIX)) {
    const priority = PRIORITIES.find((p) => priorityDropId(p) === overId)
    if (!priority || priority === item.priority) return null
    return { type: 'setPriority', id: item.id, priority }
  }
  return null
}
