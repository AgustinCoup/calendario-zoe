import { GENERAL_FOLDER_ID } from '../domain/folders'
import { clampDuration, formatMinutes, isStrictStart, latestStartMin, toMinutes } from '../domain/duration'
import { newId } from '../domain/id'
import { NOTE_MAX_LENGTH, clipNote, clipToCodePoints, codePointCount } from '../domain/validateTitle'
import type { DateKey, Item, ItemsState } from '../domain/types'
import { addFolder, deleteFolder, updateFolder, type FolderAction } from './folderActions'

export type { ItemsState }

export type ItemDraft = Omit<Item, 'id' | 'createdAt' | 'done' | 'order'>

export type Action =
  /** Another tab changed the stored document: adopt it as is (never written back). */
  | ({ type: 'replaceAll' } & ItemsState)
  | { type: 'add'; item: Item }
  | { type: 'update'; id: string; patch: Partial<Omit<Item, 'id' | 'createdAt'>> }
  | { type: 'remove'; id: string }
  | { type: 'toggleDone'; id: string }
  | { type: 'moveTo'; id: string; date: DateKey | null }
  /**
   * A drag in the week views: the task goes to `date` at `start` (no start = the all-day strip, which also drops the
   * duration). The duration is clamped so the end is at most 24:00. Other tasks' orders are never touched.
   */
  | { type: 'scheduleItem'; id: string; date: DateKey; start?: string; durationMin?: number }
  /** Manual order: the listed tasks get the dense orders 0, 1, 2... in this sequence (unknown ids are skipped). */
  | { type: 'reorder'; ids: string[] }
  | FolderAction

/** One past the highest order among the untimed tasks of `date` (the undated group when null); 0 for an empty day. */
function nextOrder(items: readonly Item[], date: DateKey | null): number {
  const orders = items.filter((i) => i.date === date && !i.start && i.order !== undefined).map((i) => i.order ?? 0)
  return Math.max(-1, ...orders) + 1
}

export function createItem(
  draft: ItemDraft,
  existing: readonly Item[],
  id: string = newId(),
  now: number = Date.now(),
): Item {
  const note = draft.note === undefined ? {} : { note: clipNote(draft.note) }
  const order = draft.start ? {} : { order: nextOrder(existing, draft.date) }
  return { ...draft, ...note, ...order, id, createdAt: now, done: false }
}

function mapItem(state: ItemsState, id: string, change: (item: Item, others: Item[]) => Item): ItemsState {
  if (!state.items.some((item) => item.id === id)) return state
  const items = state.items.map((item) =>
    item.id === id ? change(item, state.items.filter((other) => other.id !== id)) : item)
  return { ...state, items }
}

/** Timed tasks have no order; an untimed one that arrives on a day (or just lost its time) goes to its end. */
function place(previous: Item, next: Item, others: readonly Item[]): Item {
  const { order: _order, ...rest } = next
  if (next.start) return rest
  const isSettled = !previous.start && previous.date === next.date && previous.order !== undefined
  return isSettled ? next : { ...rest, order: nextOrder(others, next.date) }
}

const knownFolderId = (state: ItemsState, folderId: string): string =>
  state.folders.some((f) => f.id === folderId) ? folderId : GENERAL_FOLDER_ID

function applyUpdate(state: ItemsState, id: string, patch: Extract<Action, { type: 'update' }>['patch']): ItemsState {
  return mapItem(state, id, (item, others) => {
    const merged: Item = {
      ...item,
      ...patch,
      // An edit may not lengthen a note past max(1000, its stored length): an already-long note is never cut.
      ...(patch.note === undefined
        ? {}
        : { note: clipToCodePoints(patch.note, Math.max(NOTE_MAX_LENGTH, codePointCount(item.note ?? ''))) }),
      folderId: knownFolderId(state, patch.folderId ?? item.folderId),
    }
    return place(item, merged, others)
  })
}

function schedule(state: ItemsState, action: Extract<Action, { type: 'scheduleItem' }>): ItemsState {
  const item = state.items.find((i) => i.id === action.id)
  if (!item || (action.start !== undefined && !isStrictStart(action.start))) return state
  const { start: _start, durationMin: _duration, ...rest } = item
  const duration = action.durationMin ?? item.durationMin
  // A start with less than the minimum duration before 24:00 (23:58) moves back to 23:55 instead of ending after midnight.
  const startMin = action.start === undefined ? null : Math.min(toMinutes(action.start), latestStartMin)
  const timing =
    startMin === null
      ? {}
      : { start: formatMinutes(startMin), ...(duration === undefined ? {} : { durationMin: clampDuration(startMin, duration) }) }
  const next = place(item, { ...rest, ...timing, date: action.date }, state.items.filter((i) => i.id !== item.id))
  const isSame = (['date', 'start', 'durationMin', 'order'] as const).every((key) => next[key] === item[key])
  return isSame ? state : { ...state, items: state.items.map((i) => (i.id === item.id ? next : i)) }
}

function reorder(state: ItemsState, ids: readonly string[]): ItemsState {
  const known = ids.filter((id) => state.items.some((item) => item.id === id))
  const orderOf = new Map(known.map((id, index) => [id, index]))
  const isChanged = state.items.some((item) => orderOf.has(item.id) && item.order !== orderOf.get(item.id))
  if (!isChanged) return state
  return { ...state, items: state.items.map((item) => (orderOf.has(item.id) ? { ...item, order: orderOf.get(item.id) } : item)) }
}

export function itemsReducer(state: ItemsState, action: Action): ItemsState {
  switch (action.type) {
    case 'replaceAll':
      return { items: action.items, folders: action.folders }
    case 'add':
      return { ...state, items: [...state.items, { ...action.item, folderId: knownFolderId(state, action.item.folderId) }] }
    case 'update':
      return applyUpdate(state, action.id, action.patch)
    case 'remove':
      if (!state.items.some((item) => item.id === action.id)) return state
      return { ...state, items: state.items.filter((item) => item.id !== action.id) }
    case 'toggleDone':
      return mapItem(state, action.id, (item) => ({ ...item, done: !item.done }))
    case 'moveTo':
      return mapItem(state, action.id, (item, others) => place(item, { ...item, date: action.date }, others))
    case 'scheduleItem':
      return schedule(state, action)
    case 'reorder':
      return reorder(state, action.ids)
    case 'addFolder':
      return addFolder(state, action.folder)
    case 'updateFolder':
      return updateFolder(state, action.id, action.patch)
    case 'deleteFolder':
      return deleteFolder(state, action.id, action.mode)
  }
}
