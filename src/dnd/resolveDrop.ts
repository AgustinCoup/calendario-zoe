import { isRealDateKey } from '../domain/dates'
import type { DateKey, Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'

const DAY_PREFIX = 'day:'

export const TRAY_DROP_ID = 'tray'
export const dayDropId = (key: DateKey): string => `${DAY_PREFIX}${key}`

/** TEMPORARY (Task 21 replaces the panel targets): the open day panel's only target; dropping on it changes nothing. */
export const PANEL_DROP_ID = 'panel:day'

/** True while the id belongs to the open day panel. */
export const isPanelDropId = (id: string): boolean => id === PANEL_DROP_ID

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
  return null
}
