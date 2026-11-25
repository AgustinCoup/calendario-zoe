import { newId } from '../domain/id'
import { NOTE_MAX_LENGTH, clipNote, clipToCodePoints, codePointCount } from '../domain/validateTitle'
import type { DateKey, Item, Priority } from '../domain/types'

export type ItemDraft = Omit<Item, 'id' | 'createdAt' | 'done'>

export type Action =
  /** Another tab changed the stored document: adopt it as is (never written back). */
  | { type: 'replaceAll'; items: Item[] }
  | { type: 'add'; item: Item }
  | { type: 'update'; id: string; patch: Partial<Omit<Item, 'id' | 'createdAt'>> }
  | { type: 'remove'; id: string }
  | { type: 'toggleDone'; id: string }
  | { type: 'moveTo'; id: string; date: DateKey | null }
  | { type: 'setPriority'; id: string; priority: Priority }

export function createItem(
  draft: ItemDraft,
  id: string = newId(),
  now: number = Date.now(),
): Item {
  const note = draft.note === undefined ? {} : { note: clipNote(draft.note) }
  return { ...draft, ...note, id, createdAt: now, done: false }
}

function mapItem(state: Item[], id: string, change: (item: Item) => Item): Item[] {
  if (!state.some((item) => item.id === id)) return state
  return state.map((item) => (item.id === id ? change(item) : item))
}

export function itemsReducer(state: Item[], action: Action): Item[] {
  switch (action.type) {
    case 'replaceAll':
      return action.items
    case 'add':
      return [...state, action.item]
    case 'update':
      return mapItem(state, action.id, (item) => ({
        ...item,
        ...action.patch,
        // An edit may not lengthen a note past max(1000, its stored length): an already-long note is never cut.
        ...(action.patch.note === undefined
          ? {}
          : { note: clipToCodePoints(action.patch.note, Math.max(NOTE_MAX_LENGTH, codePointCount(item.note ?? ''))) }),
      }))
    case 'remove':
      if (!state.some((item) => item.id === action.id)) return state
      return state.filter((item) => item.id !== action.id)
    case 'toggleDone':
      return mapItem(state, action.id, (item) => ({ ...item, done: !item.done }))
    case 'moveTo':
      return mapItem(state, action.id, (item) => ({ ...item, date: action.date }))
    case 'setPriority':
      return mapItem(state, action.id, (item) => ({ ...item, priority: action.priority }))
  }
}
