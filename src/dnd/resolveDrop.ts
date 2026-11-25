import { isRealDateKey } from '../domain/dates'
import { reorderInDay, untimedOf } from '../domain/order'
import type { DateKey, Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'

const DAY_PREFIX = 'day:'
const FOLDER_PREFIX = 'folder:'
const DAY_ITEM_PREFIX = 'dayitem:'

export const TRAY_DROP_ID = 'tray'
/** The expanded folder panel: it covers part of the grid, so releasing over it must change nothing. */
export const STRIP_PANEL_DROP_ID = 'strip:panel'
export const dayDropId = (key: DateKey): string => `${DAY_PREFIX}${key}`
/** A folder tab: dropping a task there changes its folder and keeps its date. */
export const folderDropId = (folderId: string): string => `${FOLDER_PREFIX}${folderId}`
/** A reorderable row of the open day panel. */
export const dayItemDropId = (itemId: string): string => `${DAY_ITEM_PREFIX}${itemId}`

/** The open day panel's list: dropping on its free space sends a task to the end of the untimed ones. */
export const PANEL_DROP_ID = 'panel:day'

export const isDayItemDropId = (id: string): boolean => id.startsWith(DAY_ITEM_PREFIX)

/** True while the id belongs to the open day panel (its list or one of its rows). */
export const isPanelDropId = (id: string): boolean => id === PANEL_DROP_ID || isDayItemDropId(id)

/** The folder id of a folder drop target, or null for any other (or an empty) id. */
export function folderIdOfDrop(id: string): string | null {
  const folderId = id.startsWith(FOLDER_PREFIX) ? id.slice(FOLDER_PREFIX.length) : ''
  return folderId === '' ? null : folderId
}

/**
 * Inside a day: dropping on a row puts the task there (after it when it comes from above, so a downward drag lands
 * below the row it was released on); dropping on the list's free space sends it to the end.
 */
function reorderDrop(overId: string, item: Item, items: readonly Item[]): Action | null {
  if (overId === PANEL_DROP_ID) return reorderInDay(items, item.date, item.id, null)
  const targetId = overId.slice(DAY_ITEM_PREFIX.length)
  const day = untimedOf(items, item.date)
  const [from, to] = [day.findIndex((i) => i.id === item.id), day.findIndex((i) => i.id === targetId)]
  if (from < 0 || to < 0 || from === to || day[to].done) return null
  const next = day[to + 1]
  return reorderInDay(items, item.date, item.id, from < to ? (next && !next.done ? next.id : null) : targetId)
}

/** The action a drop of `item` on the target `overId` stands for, or null when nothing should change. */
export function resolveDrop(overId: string, item: Item, items: readonly Item[] = [item]): Action | null {
  if (overId === STRIP_PANEL_DROP_ID) return null
  if (isPanelDropId(overId)) return reorderDrop(overId, item, items)
  if (overId === TRAY_DROP_ID) {
    return item.date === null ? null : { type: 'moveTo', id: item.id, date: null }
  }
  const folderId = folderIdOfDrop(overId)
  if (folderId !== null) {
    return folderId === item.folderId ? null : { type: 'update', id: item.id, patch: { folderId } }
  }
  if (overId.startsWith(DAY_PREFIX)) {
    const date = overId.slice(DAY_PREFIX.length)
    if (!isRealDateKey(date) || date === item.date) return null
    return { type: 'moveTo', id: item.id, date }
  }
  return null
}
