import { createItem, itemsReducer } from './itemsReducer'
import type { Item } from '../domain/types'

const base: Item[] = [
  { id: 'a', title: 'A', date: '2026-11-24', priority: 'low', done: false, createdAt: 1 },
  { id: 'b', title: 'B', date: null, priority: 'high', done: true, createdAt: 2 },
]
const frozen = () => structuredClone(base).map((i) => Object.freeze(i))

describe('createItem', () => {
  it('fills id, createdAt and done', () => {
    expect(createItem({ title: 'X', date: null, priority: 'medium' }, 'id1', 99)).toEqual({
      id: 'id1', title: 'X', date: null, priority: 'medium', done: false, createdAt: 99,
    })
  })
  it('generates an id and timestamp by default', () => {
    const created = createItem({ title: 'X', date: null, priority: 'medium' })
    expect(created.id).toBeTruthy()
    expect(typeof created.createdAt).toBe('number')
  })
})

describe('note limit', () => {
  const long = 'n'.repeat(1500)
  const stored: Item[] = [{ id: 'a', title: 'A', date: null, priority: 'low', done: false, createdAt: 1, note: long }]

  it('createItem cuts the note at 1000 code points', () => {
    expect(createItem({ title: 'X', date: null, priority: 'low', note: long }, 'i', 1).note).toBe('n'.repeat(1000))
    expect(createItem({ title: 'X', date: null, priority: 'low', note: '😀'.repeat(1001) }, 'i', 1).note).toBe('😀'.repeat(1000))
  })

  it('createItem leaves a missing note missing', () => {
    expect('note' in createItem({ title: 'X', date: null, priority: 'low' }, 'i', 1)).toBe(false)
  })

  it('update cuts a long note but accepts clearing it and other patches', () => {
    const short: Item[] = [{ ...stored[0], note: 'short' }]
    const next = itemsReducer(short, { type: 'update', id: 'a', patch: { note: 'm'.repeat(1200) } })
    expect(next[0].note).toBe('m'.repeat(1000))
    expect(itemsReducer(stored, { type: 'update', id: 'a', patch: { note: undefined } })[0].note).toBeUndefined()
  })

  it('an edit that deletes one character of a 1500-char note keeps the other 1499', () => {
    const next = itemsReducer(stored, { type: 'update', id: 'a', patch: { note: long.slice(1) } })
    expect(next[0].note).toBe(long.slice(1))
  })

  it('lengthening an already-long note is clipped to its stored length', () => {
    const next = itemsReducer(stored, { type: 'update', id: 'a', patch: { note: `${long}zzzz` } })
    expect(next[0].note).toBe(long)
  })

  it('a patch whose note equals the stored one keeps a long note whole', () => {
    expect(itemsReducer(stored, { type: 'update', id: 'a', patch: { title: 'B', note: long } })[0].note).toBe(long)
  })

  it('a patch without a note leaves an already long stored note as it is', () => {
    expect(itemsReducer(stored, { type: 'update', id: 'a', patch: { title: 'B' } })[0].note).toBe(long)
  })

  it('replaceAll keeps long stored notes untouched', () => {
    expect(itemsReducer([], { type: 'replaceAll', items: stored })[0].note).toBe(long)
  })
})

describe('itemsReducer', () => {
  it('adds an item without mutating the input', () => {
    const state = frozen()
    const item = createItem({ title: 'C', date: null, priority: 'low' }, 'c', 3)
    const next = itemsReducer(state, { type: 'add', item })
    expect(next).toHaveLength(3)
    expect(state).toHaveLength(2)
  })

  it('updates only the target item', () => {
    const state = frozen()
    const next = itemsReducer(state, { type: 'update', id: 'a', patch: { title: 'Z' } })
    expect(next[0].title).toBe('Z')
    expect(next[1]).toBe(state[1])
    expect(state[0].title).toBe('A')
  })

  it('removes an item', () => {
    expect(itemsReducer(frozen(), { type: 'remove', id: 'a' }).map((i) => i.id)).toEqual(['b'])
  })

  it('toggleDone twice returns to the original state', () => {
    const state = frozen()
    const once = itemsReducer(state, { type: 'toggleDone', id: 'a' })
    expect(once[0].done).toBe(true)
    expect(itemsReducer(once, { type: 'toggleDone', id: 'a' })).toEqual(state)
  })

  it('moveTo null sends the item to the tray', () => {
    const next = itemsReducer(frozen(), { type: 'moveTo', id: 'a', date: null })
    expect(next[0].date).toBeNull()
  })

  it('moveTo a date schedules the item', () => {
    const next = itemsReducer(frozen(), { type: 'moveTo', id: 'b', date: '2026-12-01' })
    expect(next[1].date).toBe('2026-12-01')
  })

  it('setPriority changes priority', () => {
    const next = itemsReducer(frozen(), { type: 'setPriority', id: 'a', priority: 'high' })
    expect(next[0].priority).toBe('high')
  })

  it('returns the same state reference for unknown ids', () => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'toggleDone', id: 'zzz' })).toBe(state)
    expect(itemsReducer(state, { type: 'update', id: 'zzz', patch: { title: 'x' } })).toBe(state)
    expect(itemsReducer(state, { type: 'moveTo', id: 'zzz', date: null })).toBe(state)
    expect(itemsReducer(state, { type: 'setPriority', id: 'zzz', priority: 'low' })).toBe(state)
    expect(itemsReducer(state, { type: 'remove', id: 'zzz' })).toBe(state)
  })
})
