import { createItem, itemsReducer, type ItemsState } from './itemsReducer'
import { GENERAL_FOLDER, GENERAL_FOLDER_ID } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { deepFreeze } from '../test-utils/deepFreeze'

const work: Folder = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 5 }
const home: Folder = { id: 'home', name: 'Casa', color: '#4d6e3a', createdAt: 6 }
const mk = (o: Partial<Item> & { id: string }): Item => ({
  title: o.id.toUpperCase(), date: null, folderId: GENERAL_FOLDER_ID, done: false, createdAt: 1, ...o,
})
const base: ItemsState = {
  folders: [GENERAL_FOLDER, work, home],
  items: [mk({ id: 'a', date: '2026-11-24', order: 0 }), mk({ id: 'b', done: true, createdAt: 2 })],
}
const frozen = (): ItemsState => deepFreeze(structuredClone(base))
const draft = { title: 'X', date: null, folderId: GENERAL_FOLDER_ID }

describe('createItem', () => {
  it('fills id, createdAt and done, and orders an untimed undated task first', () => {
    expect(createItem(draft, [], 'id1', 99)).toEqual({
      id: 'id1', title: 'X', date: null, folderId: 'general', done: false, createdAt: 99, order: 0,
    })
  })

  it('generates an id and timestamp by default', () => {
    const created = createItem(draft, [])
    expect(created.id).toBeTruthy()
    expect(typeof created.createdAt).toBe('number')
  })

  it('places an untimed task after the highest order of that day only', () => {
    const existing = [
      mk({ id: 'p', date: '2026-11-24', order: 3 }),
      mk({ id: 'q', date: '2026-11-24', order: 1 }),
      mk({ id: 'other', date: '2026-11-25', order: 9 }),
      mk({ id: 'timed', date: '2026-11-24', start: '08:00' }),
    ]
    expect(createItem({ ...draft, date: '2026-11-24' }, existing, 'n', 1).order).toBe(4)
    expect(createItem({ ...draft, date: '2026-11-26' }, existing, 'n', 1).order).toBe(0)
  })

  it('counts a day whose untimed tasks have no order as already occupied', () => {
    expect(createItem({ ...draft, date: '2026-11-24' }, [mk({ id: 'p', date: '2026-11-24' })], 'n', 1).order).toBe(0)
  })

  it('gives a timed task no order', () => {
    const created = createItem({ ...draft, date: '2026-11-24', start: '09:00' }, [], 'n', 1)
    expect('order' in created).toBe(false)
  })
})

describe('note limit', () => {
  const long = 'n'.repeat(1500)
  const stored: ItemsState = { folders: [GENERAL_FOLDER], items: [mk({ id: 'a', note: long })] }
  const noteOf = (state: ItemsState) => state.items[0].note

  it('createItem cuts the note at 1000 code points', () => {
    expect(createItem({ ...draft, note: long }, [], 'i', 1).note).toBe('n'.repeat(1000))
    expect(createItem({ ...draft, note: '😀'.repeat(1001) }, [], 'i', 1).note).toBe('😀'.repeat(1000))
  })

  it('createItem leaves a missing note missing', () => {
    expect('note' in createItem(draft, [], 'i', 1)).toBe(false)
  })

  it('update cuts a long note but accepts clearing it and other patches', () => {
    const short: ItemsState = { ...stored, items: [mk({ id: 'a', note: 'short' })] }
    const next = itemsReducer(short, { type: 'update', id: 'a', patch: { note: 'm'.repeat(1200) } })
    expect(noteOf(next)).toBe('m'.repeat(1000))
    expect(noteOf(itemsReducer(stored, { type: 'update', id: 'a', patch: { note: undefined } }))).toBeUndefined()
  })

  it('an edit that deletes one character of a 1500-char note keeps the other 1499', () => {
    expect(noteOf(itemsReducer(stored, { type: 'update', id: 'a', patch: { note: long.slice(1) } }))).toBe(long.slice(1))
  })

  it('lengthening an already-long note is clipped to its stored length', () => {
    expect(noteOf(itemsReducer(stored, { type: 'update', id: 'a', patch: { note: `${long}zzzz` } }))).toBe(long)
  })

  it('a patch whose note equals the stored one keeps a long note whole', () => {
    expect(noteOf(itemsReducer(stored, { type: 'update', id: 'a', patch: { title: 'B', note: long } }))).toBe(long)
  })

  it('a patch without a note leaves an already long stored note as it is', () => {
    expect(noteOf(itemsReducer(stored, { type: 'update', id: 'a', patch: { title: 'B' } }))).toBe(long)
  })

  it('replaceAll keeps long stored notes untouched', () => {
    expect(noteOf(itemsReducer({ items: [], folders: [GENERAL_FOLDER] }, { type: 'replaceAll', ...stored }))).toBe(long)
  })
})

describe('itemsReducer', () => {
  it('adds an item without mutating the input', () => {
    const state = frozen()
    const item = createItem({ ...draft, title: 'C' }, state.items, 'c', 3)
    const next = itemsReducer(state, { type: 'add', item })
    expect(next.items).toHaveLength(3)
    expect(state.items).toHaveLength(2)
  })

  it('updates only the target item', () => {
    const state = frozen()
    const next = itemsReducer(state, { type: 'update', id: 'a', patch: { title: 'Z' } })
    expect(next.items[0].title).toBe('Z')
    expect(next.items[1]).toBe(state.items[1])
    expect(next.folders).toBe(state.folders)
    expect(state.items[0].title).toBe('A')
  })

  it('removes an item', () => {
    expect(itemsReducer(frozen(), { type: 'remove', id: 'a' }).items.map((i) => i.id)).toEqual(['b'])
  })

  it('toggleDone twice returns to the original state', () => {
    const state = frozen()
    const once = itemsReducer(state, { type: 'toggleDone', id: 'a' })
    expect(once.items[0].done).toBe(true)
    expect(itemsReducer(once, { type: 'toggleDone', id: 'a' })).toEqual(state)
  })

  it('moveTo null sends the item to the tray', () => {
    expect(itemsReducer(frozen(), { type: 'moveTo', id: 'a', date: null }).items[0].date).toBeNull()
  })

  it('moveTo a date schedules the item at the end of that day', () => {
    const state = frozen()
    const next = itemsReducer(state, { type: 'moveTo', id: 'b', date: '2026-11-24' })
    expect(next.items[1]).toMatchObject({ date: '2026-11-24', order: 1 })
  })

  it('moveTo the same date keeps the item where it is', () => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'moveTo', id: 'a', date: '2026-11-24' }).items[0]).toEqual(state.items[0])
  })

  it('moveTo keeps a timed task without an order', () => {
    const state: ItemsState = { ...base, items: [mk({ id: 't', date: '2026-11-24', start: '09:00' })] }
    expect('order' in itemsReducer(state, { type: 'moveTo', id: 't', date: '2026-11-25' }).items[0]).toBe(false)
  })

  it('an update that changes the date or untimes a task sends it to the end of its day; a timed one loses its order', () => {
    const state: ItemsState = {
      ...base,
      items: [mk({ id: 'p', date: '2026-11-24', order: 4 }), mk({ id: 'q', date: '2026-11-25', order: 0 }), mk({ id: 't', date: '2026-11-24', start: '09:00' })],
    }
    expect(itemsReducer(state, { type: 'update', id: 'q', patch: { date: '2026-11-24' } }).items[1].order).toBe(5)
    expect(itemsReducer(state, { type: 'update', id: 't', patch: { start: undefined } }).items[2].order).toBe(5)
    expect('order' in itemsReducer(state, { type: 'update', id: 'p', patch: { start: '10:00' } }).items[0]).toBe(false)
    expect(itemsReducer(state, { type: 'update', id: 'p', patch: { title: 'only' } }).items[0].order).toBe(4)
  })

  it('returns the same state reference for unknown ids', () => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'toggleDone', id: 'zzz' })).toBe(state)
    expect(itemsReducer(state, { type: 'update', id: 'zzz', patch: { title: 'x' } })).toBe(state)
    expect(itemsReducer(state, { type: 'moveTo', id: 'zzz', date: null })).toBe(state)
    expect(itemsReducer(state, { type: 'remove', id: 'zzz' })).toBe(state)
  })

  it('replaceAll adopts items and folders as they are', () => {
    const next = itemsReducer(frozen(), { type: 'replaceAll', items: [], folders: [GENERAL_FOLDER, work] })
    expect(next).toEqual({ items: [], folders: [GENERAL_FOLDER, work] })
  })
})

describe('tasks are never orphaned', () => {
  it('add with an unknown folderId lands in General', () => {
    const item = createItem({ ...draft, folderId: 'ghost' }, [], 'n', 1)
    expect(itemsReducer(frozen(), { type: 'add', item }).items[2].folderId).toBe('general')
  })

  it('add and update keep a known folder', () => {
    const state = itemsReducer(frozen(), { type: 'add', item: createItem({ ...draft, folderId: 'work' }, [], 'n', 1) })
    expect(state.items[2].folderId).toBe('work')
    expect(itemsReducer(state, { type: 'update', id: 'a', patch: { folderId: 'home' } }).items[0].folderId).toBe('home')
  })

  it('update to an unknown folderId lands in General', () => {
    const state = itemsReducer(frozen(), { type: 'update', id: 'a', patch: { folderId: 'work' } })
    expect(itemsReducer(state, { type: 'update', id: 'a', patch: { folderId: 'ghost' } }).items[0].folderId).toBe('general')
  })
})

describe('addFolder', () => {
  const fresh: Folder = { id: 'new', name: '  Estudio ', color: '#6b4a8c', createdAt: 9 }

  it('appends a folder with a cleaned name', () => {
    const state = frozen()
    const next = itemsReducer(state, { type: 'addFolder', folder: fresh })
    expect(next.folders.at(-1)).toEqual({ ...fresh, name: 'Estudio' })
    expect(next.items).toBe(state.items)
  })

  it.each([
    ['an empty name', { name: '   ' }],
    ['an invisible-only name', { name: '​⁠' }],
    ['a 41-character name', { name: 'a'.repeat(41) }],
    ['an invalid colour', { color: 'red' }],
    ['a short hex colour', { color: '#abc' }],
    ['a duplicate name, ignoring case and surrounding spaces', { name: ' trabajo ' }],
    ['the reserved General name in any case', { name: 'GENERAL' }],
    ['an id that already exists', { id: 'work' }],
  ])('returns the same state for %s', (_n, change) => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'addFolder', folder: { ...fresh, ...change } })).toBe(state)
  })
})

describe('updateFolder', () => {
  it('renames and recolours a folder', () => {
    const next = itemsReducer(frozen(), { type: 'updateFolder', id: 'work', patch: { name: ' Oficina ', color: '#c9a0dc' } })
    expect(next.folders[1]).toEqual({ ...work, name: 'Oficina', color: '#c9a0dc' })
  })

  it('ignores an invalid name or colour but applies the valid half', () => {
    const next = itemsReducer(frozen(), { type: 'updateFolder', id: 'work', patch: { name: '  ', color: '#c9a0dc' } })
    expect(next.folders[1]).toEqual({ ...work, color: '#c9a0dc' })
  })

  it('returns the same state for a duplicate name, a bad patch, an unknown id or a no-op', () => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'updateFolder', id: 'work', patch: { name: 'CASA' } })).toBe(state)
    expect(itemsReducer(state, { type: 'updateFolder', id: 'work', patch: { color: 'nope' } })).toBe(state)
    expect(itemsReducer(state, { type: 'updateFolder', id: 'ghost', patch: { name: 'Nuevo' } })).toBe(state)
    expect(itemsReducer(state, { type: 'updateFolder', id: 'work', patch: {} })).toBe(state)
    expect(itemsReducer(state, { type: 'updateFolder', id: 'work', patch: { name: 'Trabajo' } })).toBe(state)
  })

  it('allows a case-only rename of the same folder', () => {
    expect(itemsReducer(frozen(), { type: 'updateFolder', id: 'work', patch: { name: 'TRABAJO' } }).folders[1].name).toBe('TRABAJO')
  })

  it('lets General change colour but never its name', () => {
    const next = itemsReducer(frozen(), { type: 'updateFolder', id: 'general', patch: { name: 'Otro', color: '#c9a0dc' } })
    expect(next.folders[0]).toEqual({ ...GENERAL_FOLDER, color: '#c9a0dc' })
    const state = frozen()
    expect(itemsReducer(state, { type: 'updateFolder', id: 'general', patch: { name: 'Otro' } })).toBe(state)
  })
})

describe('deleteFolder', () => {
  const withTasks: ItemsState = {
    folders: [GENERAL_FOLDER, work, home],
    items: [
      mk({ id: 'g' }),
      mk({ id: 'w1', folderId: 'work', date: '2026-11-24', order: 2 }),
      mk({ id: 'w2', folderId: 'work', date: null, start: '09:00' }),
      mk({ id: 'h', folderId: 'home' }),
    ],
  }

  it('move sends the tasks to General keeping their dates and order', () => {
    const next = itemsReducer(deepFreeze(structuredClone(withTasks)), { type: 'deleteFolder', id: 'work', mode: 'move' })
    expect(next.folders.map((f) => f.id)).toEqual(['general', 'home'])
    expect(next.items.map((i) => [i.id, i.folderId])).toEqual([['g', 'general'], ['w1', 'general'], ['w2', 'general'], ['h', 'home']])
    expect(next.items[1]).toMatchObject({ date: '2026-11-24', order: 2 })
    expect(next.items[2]).toMatchObject({ start: '09:00' })
  })

  it('remove deletes exactly the tasks of that folder', () => {
    const next = itemsReducer(deepFreeze(structuredClone(withTasks)), { type: 'deleteFolder', id: 'work', mode: 'remove' })
    expect(next.folders.map((f) => f.id)).toEqual(['general', 'home'])
    expect(next.items.map((i) => i.id)).toEqual(['g', 'h'])
  })

  it('deleting an empty folder just removes it', () => {
    const state = deepFreeze(structuredClone(withTasks))
    const next = itemsReducer(state, { type: 'deleteFolder', id: 'home', mode: 'remove' })
    expect(next.items.map((i) => i.id)).toEqual(['g', 'w1', 'w2'])
  })

  it.each(['move', 'remove'] as const)('never deletes General (%s)', (mode) => {
    const state = deepFreeze(structuredClone(withTasks))
    expect(itemsReducer(state, { type: 'deleteFolder', id: 'general', mode })).toBe(state)
  })

  it('returns the same state for an unknown folder', () => {
    const state = frozen()
    expect(itemsReducer(state, { type: 'deleteFolder', id: 'ghost', mode: 'move' })).toBe(state)
  })

  it('leaves every task in an existing folder', () => {
    const next = itemsReducer(withTasks, { type: 'deleteFolder', id: 'work', mode: 'move' })
    const ids = new Set(next.folders.map((f) => f.id))
    expect(next.items.every((i) => ids.has(i.folderId))).toBe(true)
  })
})

describe('reorder', () => {
  const seed = (): ItemsState => ({
    folders: [GENERAL_FOLDER],
    items: [
      { id: 'a', title: 'a', date: '2026-11-24', folderId: 'general', order: 0, done: false, createdAt: 1 },
      { id: 'b', title: 'b', date: '2026-11-24', folderId: 'general', order: 1, done: false, createdAt: 2 },
      { id: 'c', title: 'c', date: '2026-11-25', folderId: 'general', order: 0, done: false, createdAt: 3 },
    ],
  })
  it('assigns dense orders in the given sequence and touches nothing else', () => {
    const state = deepFreeze(seed())
    const next = itemsReducer(state, { type: 'reorder', ids: ['b', 'a'] })
    expect(next.items.map((i) => [i.id, i.order])).toEqual([['a', 1], ['b', 0], ['c', 0]])
    expect(next.folders).toBe(state.folders)
  })
  it('ignores unknown ids and returns the same state when nothing changes', () => {
    const state = seed()
    expect(itemsReducer(state, { type: 'reorder', ids: ['a', 'b'] })).toBe(state)
    expect(itemsReducer(state, { type: 'reorder', ids: [] })).toBe(state)
    expect(itemsReducer(state, { type: 'reorder', ids: ['zz', 'a'] })).toBe(state)
    expect(itemsReducer(state, { type: 'reorder', ids: ['zz', 'b', 'a'] }).items.map((i) => i.order)).toEqual([1, 0, 0])
  })
})
