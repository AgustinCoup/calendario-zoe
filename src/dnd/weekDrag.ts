import { toMinutes } from '../domain/duration'
import type { DateKey, Item } from '../domain/types'
import { linearScale } from '../ui/weeks/elasticScale'
import type { ElasticScale } from '../ui/weeks/elasticScale'
import type { Action } from '../state/itemsReducer'
import { GRID_DRAG_PREFIX } from './dragData'
import type { DragData } from './dragData'
import { DEFAULT_DRAG_STEP_MIN } from './dragStep'
import { formatMinutes, resolveTimeDrop } from './timeDrop'
import type { TimeCursor, TimeRange, WeekTarget } from './timeDrop'

const DAY_PREFIX = 'day:'

/**
 * A week cell registers this as its droppable data: the timeline range tells the shell "this day has hours",
 * `scale` is how its row draws them (spec §6.4) and `stepMin` is the drag precision of the view (spec §6.6).
 */
export interface WeekDropData {
  week: TimeRange
  scale: ElasticScale
  stepMin: number
}

/** The part of a dnd-kit drag event the weeks need (a structural subset, so tests can build it by hand). */
export interface WeekDragEvent {
  active: { id: string | number; data: { current?: unknown }; rect?: { current: { initial: { top: number } | null } } }
  over: { id: string | number; data?: { current?: unknown } } | null
  activatorEvent?: Event
  delta?: { x: number; y: number }
  /** Where the pointer really is (the shell tracks it; dnd-kit's delta can lag behind it). */
  pointerY?: number
  /** The dragged block's top edge when the drag began (the shell measures it before a Fit range widens under it). */
  originTop?: number | null
}

/** The timeline range of the week cell a drag is over, or null for anything else (month cell, tray, folder tab...). */
export const weekRangeOf = (over: WeekDragEvent['over']): TimeRange | null =>
  (over?.data?.current as Partial<WeekDropData> | undefined)?.week ?? null

/** How the row of the week cell a drag is over draws its hours (linear when the data names no scale). */
export function weekScaleOf(over: WeekDragEvent['over']): ElasticScale | null {
  const data = over?.data?.current as Partial<WeekDropData> | undefined
  return data?.week ? (data.scale ?? linearScale(data.week)) : null
}

/** The drag step of the week cell a drag is over (every cell of the app names one). */
export const weekStepOf = (over: WeekDragEvent['over']): number =>
  (over?.data?.current as Partial<WeekDropData> | undefined)?.stepMin ?? DEFAULT_DRAG_STEP_MIN

/** The day and start a keyboard cursor stands for. */
export const targetOfCursor = (cursor: TimeCursor): WeekTarget => ({
  date: cursor.date,
  start: cursor.minutes === null ? null : formatMinutes(cursor.minutes),
})

const cellOf = (date: DateKey): HTMLElement | null => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${date}"]`)

/**
 * Where the dragged block's top edge sits now, measured on the page. Falls back to dnd-kit's rect when the block
 * cannot be measured (jsdom, hidden). The shell calls it when a drag begins (before a Fit range widens and the
 * row's scale moves the block); `blockTop` prefers that reading.
 */
export function measureBlockTop(event: Pick<WeekDragEvent, 'active'>): number | null {
  const itemId = (event.active.data.current as Partial<DragData> | undefined)?.itemId
  // Only a grid block is still in its cell; a chip (folder panel, tray) is measured by dnd-kit's own rect.
  const isGridDrag = String(event.active.id).startsWith(GRID_DRAG_PREFIX)
  const rect = isGridDrag && itemId ? document.querySelector(`.day-timeline [data-item-id="${itemId}"]`)?.getBoundingClientRect() : undefined
  if (rect && rect.height > 0) return rect.top
  return event.active.rect?.current.initial?.top ?? null
}

/** Where the dragged block's top edge sat when the drag began: a range that widens during the drag moves it. */
const blockTop = (event: WeekDragEvent): number | null => event.originTop ?? measureBlockTop(event)

/** The all-day target for the cell, or its own time when the cell cannot be measured (jsdom, hidden). */
function pointerTarget(event: WeekDragEvent, date: DateKey, scale: ElasticScale, step: number, own: string | null): WeekTarget {
  const timeline = cellOf(date)?.querySelector('.day-timeline')
  const pointer = event.activatorEvent
  if (!timeline || !pointer || !('clientY' in pointer)) return { date, start: own }
  const startY = (pointer as PointerEvent).clientY
  const pointerY = event.pointerY ?? startY + (event.delta?.y ?? 0)
  const rect = timeline.getBoundingClientRect()
  // Above the timeline (the day number and the all-day strip): "all day".
  if (pointerY < rect.top) return { date, start: null }
  // The block's own top edge (not the pointer) decides the time, so a block grabbed low still lands where it looks.
  const origin = blockTop(event)
  const top = origin === null ? pointerY : origin + (pointerY - startY)
  return { date, start: resolveTimeDrop(top, rect, scale.range, step, scale).start }
}

/**
 * Where a drag over a week cell would land: the day, and the start (null = all-day strip). A keyboard drag follows
 * its cursor; a pointer drag reads the pointer against the cell's timeline. Null when the target is not a week cell.
 */
export function resolveWeekTarget(event: WeekDragEvent, cursor: TimeCursor | null): WeekTarget | null {
  const scale = weekScaleOf(event.over)
  if (!event.over || !scale) return null
  const date = String(event.over.id).slice(DAY_PREFIX.length)
  const own = (event.active.data.current as DragData | undefined)?.start ?? null
  if (event.activatorEvent instanceof KeyboardEvent) {
    // Without a cursor (no arrow yet, or the neighbour-jump fallback) the task keeps its own hour.
    if (!cursor) return { date, start: own }
    return targetOfCursor(cursor)
  }
  return pointerTarget(event, date, scale, weekStepOf(event.over), own)
}

/** The action a drop at `target` stands for, or null when the task already is there. */
export function weekActionFor(item: Item, target: WeekTarget): Action | null {
  if (target.date === item.date && target.start === (item.start ?? null)) return null
  return { type: 'scheduleItem', id: item.id, date: target.date, ...(target.start === null ? {} : { start: target.start }) }
}

/** The cursor a keyboard drag starts from: the lifted task's own day and hour. */
export const cursorOf = (data: DragData | undefined): TimeCursor | null =>
  data?.date ? { date: data.date, minutes: data.start ? toMinutes(data.start) : null } : null

export const isSameTarget = (a: WeekTarget | null, b: WeekTarget | null): boolean =>
  a === b || (a !== null && b !== null && a.date === b.date && a.start === b.start)
