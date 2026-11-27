import { GENERAL_FOLDER, GENERAL_FOLDER_ID } from '../domain/folders'
import type { Item } from '../domain/types'
import { createLocalItemStorage } from '../storage/itemStorage'
import { deepFreeze } from '../test-utils/deepFreeze'
import { fakeStorage } from '../test-utils/fakeStorage'
import { itemsReducer, type ItemsState } from './itemsReducer'

const mk = (o: Partial<Item> & { id: string }): Item => ({
  title: o.id.toUpperCase(), date: null, folderId: GENERAL_FOLDER_ID, done: false, createdAt: 1, ...o,
})
const seed = (): ItemsState =>
  deepFreeze({
    folders: [GENERAL_FOLDER],
    items: [
      mk({ id: 'timed', date: '2026-11-24', start: '09:00', durationMin: 90 }),
      mk({ id: 'free', date: '2026-11-24', order: 4 }),
      mk({ id: 'other', date: '2026-11-25', order: 0 }),
      mk({ id: 'other2', date: '2026-11-25', order: 3 }),
    ],
  })
const find = (s: ItemsState, id: string) => s.items.find((i) => i.id === id) as Item

describe('scheduleItem', () => {
  it('sets the date, the start and keeps the duration', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'timed', date: '2026-11-26', start: '14:15' })
    expect(find(next, 'timed')).toMatchObject({ date: '2026-11-26', start: '14:15', durationMin: 90 })
    expect(find(next, 'timed').order).toBeUndefined()
  })

  it('applies a new duration', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '09:00', durationMin: 30 })
    expect(find(next, 'timed').durationMin).toBe(30)
  })

  it('clamps the duration so the end is at most 24:00', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '23:00' })
    expect(find(next, 'timed')).toMatchObject({ start: '23:00', durationMin: 60 })
    const late = itemsReducer(seed(), { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '23:45', durationMin: 120 })
    expect(find(late, 'timed').durationMin).toBe(15)
  })

  it('does not invent a duration for a task that had none (the default hour is not stored)', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'free', date: '2026-11-24', start: '10:00' })
    expect(find(next, 'free').start).toBe('10:00')
    expect(find(next, 'free').durationMin).toBeUndefined()
    expect(find(next, 'free').order).toBeUndefined()
  })

  it('clears start and duration when the start is omitted (the all-day strip) and puts it last among that day', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'timed', date: '2026-11-25' })
    const moved = find(next, 'timed')
    expect(moved.start).toBeUndefined()
    expect(moved.durationMin).toBeUndefined()
    expect(moved.date).toBe('2026-11-25')
    expect(moved.order).toBe(4)
  })

  it('never changes the order of other tasks', () => {
    const state = seed()
    const next = itemsReducer(state, { type: 'scheduleItem', id: 'timed', date: '2026-11-25' })
    for (const id of ['free', 'other', 'other2']) expect(find(next, id)).toBe(find(state, id))
  })

  it('keeps the order of an untimed task that stays untimed on its day', () => {
    const state = seed()
    expect(itemsReducer(state, { type: 'scheduleItem', id: 'free', date: '2026-11-24' })).toBe(state)
  })

  it('an untimed task arriving on another day goes to its end', () => {
    const next = itemsReducer(seed(), { type: 'scheduleItem', id: 'free', date: '2026-11-25' })
    expect(find(next, 'free').order).toBe(4)
  })

  it('returns the same state when nothing changes or the task / start is invalid', () => {
    const state = seed()
    expect(itemsReducer(state, { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '09:00' })).toBe(state)
    expect(itemsReducer(state, { type: 'scheduleItem', id: 'nope', date: '2026-11-24', start: '09:00' })).toBe(state)
    expect(itemsReducer(state, { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '24:00' })).toBe(state)
    expect(itemsReducer(state, { type: 'scheduleItem', id: 'timed', date: '2026-11-24', start: '9:00' })).toBe(state)
  })
})

describe('scheduleItem with off-grid starts', () => {
  const off = (start: string, durationMin: number): ItemsState =>
    deepFreeze({ folders: [GENERAL_FOLDER], items: [mk({ id: 'o', date: '2026-11-24', start, durationMin })] })

  it('never stores a duration that is not a whole number of steps', () => {
    const next = itemsReducer(off('10:07', 60), { type: 'scheduleItem', id: 'o', date: '2026-11-24', start: '10:07', durationMin: 83 })
    expect(find(next, 'o').durationMin).toBe(90)
  })

  it('a 22:07 task of 120 min moved to another day keeps a valid duration ending by 24:00', () => {
    const next = itemsReducer(off('22:07', 120), { type: 'scheduleItem', id: 'o', date: '2026-11-25', start: '22:07' })
    expect(find(next, 'o').durationMin).toBe(105)
  })

  it('a start with less than one step before 24:00 is clamped to 23:45', () => {
    const next = itemsReducer(off('09:00', 60), { type: 'scheduleItem', id: 'o', date: '2026-11-25', start: '23:50' })
    expect(find(next, 'o')).toMatchObject({ start: '23:45', durationMin: 15 })
  })

  it('the saved document reloads as valid, not corrupt', () => {
    const states = [
      itemsReducer(off('10:07', 60), { type: 'scheduleItem', id: 'o', date: '2026-11-24', start: '10:07', durationMin: 83 }),
      itemsReducer(off('22:07', 120), { type: 'scheduleItem', id: 'o', date: '2026-11-25', start: '22:07' }),
      itemsReducer(off('09:00', 60), { type: 'scheduleItem', id: 'o', date: '2026-11-25', start: '23:50' }),
    ]
    for (const state of states) {
      const fake = fakeStorage()
      const storage = createLocalItemStorage(fake)
      expect(storage.save(state).ok).toBe(true)
      expect(createLocalItemStorage(fake).load().status).toBe('ok')
    }
  })
})
