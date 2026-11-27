import type { DateKey, Item } from '../domain/types'

/** What each draggable carries so the shell can find the item, name it aloud and start a keyboard drag in the weeks. */
export interface DragData {
  itemId: string
  title: string
  date?: DateKey | null
  start?: string
}

export type DragSource = 'grid' | 'tray' | 'day'

/** The same item can be on screen twice (grid and day panel), so draggable ids carry their origin. */
export const dragId = (source: DragSource, itemId: string): string => `${source}-drag:${itemId}`

export const dragDataOf = (item: Item): DragData => ({ itemId: item.id, title: item.title, date: item.date, start: item.start })
