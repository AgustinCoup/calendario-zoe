import type { Item } from '../domain/types'
import {
  dayDropId, dayItemDropId, folderDropId, folderIdOfDrop, isDayItemDropId, isPanelDropId, PANEL_DROP_ID, resolveDrop,
  TRAY_DROP_ID,
} from './resolveDrop'

const item = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea',
  date: '2026-11-24',
  folderId: 'general',
  done: false,
  createdAt: 1,
  ...over,
})

describe('id builders', () => {
  test('use the documented formats', () => {
    expect(dayDropId('2026-11-25')).toBe('day:2026-11-25')
    expect(TRAY_DROP_ID).toBe('tray')
    expect(PANEL_DROP_ID).toBe('panel:day')
    expect(isPanelDropId('panel:day')).toBe(true)
    expect(isPanelDropId('day:2026-11-25')).toBe(false)
    expect(folderDropId('f1')).toBe('folder:f1')
    expect(folderIdOfDrop('folder:f1')).toBe('f1')
    expect(folderIdOfDrop('folder:')).toBeNull()
    expect(folderIdOfDrop('day:2026-11-25')).toBeNull()
    expect(dayItemDropId('a')).toBe('dayitem:a')
    expect(isDayItemDropId('dayitem:a')).toBe(true)
    expect(isDayItemDropId('day:2026-11-25')).toBe(false)
  })
  test('the day panel targets (its list and its rows) count as the open panel', () => {
    expect(isPanelDropId(dayItemDropId('a'))).toBe(true)
  })
})

describe('resolveDrop onto a folder', () => {
  test('changes the folder and keeps the date', () => {
    expect(resolveDrop('folder:f1', item())).toEqual({ type: 'update', id: 'a', patch: { folderId: 'f1' } })
  })
  test('keeps an undated task undated', () => {
    expect(resolveDrop('folder:f1', item({ date: null }))).toEqual({ type: 'update', id: 'a', patch: { folderId: 'f1' } })
  })
  test('does nothing for the folder it already has', () => {
    expect(resolveDrop('folder:general', item())).toBeNull()
    expect(resolveDrop('folder:', item())).toBeNull()
  })
})

describe('resolveDrop inside the day panel', () => {
  const DAY = '2026-11-24'
  const items = [
    item({ id: 'a', order: 0 }),
    item({ id: 'b', order: 1 }),
    item({ id: 'c', order: 2 }),
    item({ id: 't', start: '09:00' }),
    item({ id: 'd', done: true, order: 3 }),
  ]
  const moved = (id: string) => items.find((i) => i.id === id)!

  test('dropping on a row above puts the task before it', () => {
    expect(resolveDrop(dayItemDropId('a'), moved('c'), items)).toEqual({ type: 'reorder', ids: ['c', 'a', 'b', 'd'] })
  })
  test('dropping on a row below puts the task after it', () => {
    expect(resolveDrop(dayItemDropId('b'), moved('a'), items)).toEqual({ type: 'reorder', ids: ['b', 'a', 'c', 'd'] })
    expect(resolveDrop(dayItemDropId('c'), moved('a'), items)).toEqual({ type: 'reorder', ids: ['b', 'c', 'a', 'd'] })
  })
  test('dropping on the empty part of the list sends the task to the end', () => {
    expect(resolveDrop(PANEL_DROP_ID, moved('a'), items)).toEqual({ type: 'reorder', ids: ['b', 'c', 'a', 'd'] })
  })
  test('dropping on itself, on a timed or finished row, or a timed task being moved does nothing', () => {
    expect(resolveDrop(dayItemDropId('a'), moved('a'), items)).toBeNull()
    expect(resolveDrop(dayItemDropId('t'), moved('a'), items)).toBeNull()
    expect(resolveDrop(dayItemDropId('d'), moved('a'), items)).toBeNull()
    expect(resolveDrop(dayItemDropId('a'), moved('t'), items)).toBeNull()
    expect(resolveDrop(PANEL_DROP_ID, moved('t'), items)).toBeNull()
    expect(resolveDrop(dayItemDropId('zz'), moved('a'), items)).toBeNull()
  })
  test('the date of the moved task is the day that is reordered', () => {
    expect(DAY).toBe(moved('a').date)
  })
})

describe('resolveDrop', () => {
  test('a different day moves the item there', () => {
    expect(resolveDrop('day:2026-11-25', item())).toEqual({ type: 'moveTo', id: 'a', date: '2026-11-25' })
  })

  test('an undated item can be dropped on a day', () => {
    expect(resolveDrop('day:2026-11-25', item({ date: null }))).toEqual({ type: 'moveTo', id: 'a', date: '2026-11-25' })
  })

  test('the folder panel is a no-op target for dated and undated items', () => {
    expect(resolveDrop('strip:panel', item({ date: '2026-11-24' }))).toBeNull()
    expect(resolveDrop('strip:panel', item({ date: null }))).toBeNull()
  })

  test('the tray makes the item undated', () => {
    expect(resolveDrop('tray', item())).toEqual({ type: 'moveTo', id: 'a', date: null })
  })

  test('the same day, or the tray for an undated item, do nothing', () => {
    expect(resolveDrop('day:2026-11-24', item())).toBeNull()
    expect(resolveDrop('tray', item({ date: null }))).toBeNull()
  })

  test.each(['', 'nope', 'day:', 'day:abc', 'day:2026-02-30', 'day:2026-13-01', 'day:1800-01-01', 'folders:f1', 'dayitem', 'Folder:f1', 'tray:x', 'Tray', 'day:2026-11-25x'])(
    'malformed or unknown id %j does nothing',
    (id) => {
      expect(resolveDrop(id, item())).toBeNull()
    },
  )
})
