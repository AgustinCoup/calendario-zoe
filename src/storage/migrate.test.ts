import { describe, expect, it } from 'vitest'
import { GENERAL_FOLDER } from '../domain/folders'
import { migrateV1 } from './migrate'

const v1Item = (o: Record<string, unknown> & { id: string }) => ({
  title: o.id, date: '2026-11-24', priority: 'medium', done: false, createdAt: 1, ...o,
})
const doc = (items: unknown[], extra: Record<string, unknown> = {}) => ({ version: 1, items, ...extra })
const only = (item: Record<string, unknown> & { id: string }) =>
  migrateV1(doc([v1Item(item)])).items[0] as unknown as Record<string, unknown>

describe('migrateV1', () => {
  it('moves every task to the General folder and drops its priority', () => {
    const { items, folders } = migrateV1(doc([v1Item({ id: 'a', priority: 'high' }), v1Item({ id: 'b', priority: 'low' })]))
    expect(folders).toEqual([GENERAL_FOLDER])
    expect(items.map((i) => i.folderId)).toEqual(['general', 'general'])
    expect(items.every((i) => !('priority' in i))).toBe(true)
  })

  it('drops an invalid priority and still assigns General', () => {
    const item = only({ id: 'a', priority: 'urgentisima' })
    expect(item.folderId).toBe('general')
    expect('priority' in item).toBe(false)
  })

  it('keeps a strict HH:MM time as start and removes time', () => {
    const item = only({ id: 'a', time: '09:30' })
    expect(item.start).toBe('09:30')
    expect('time' in item).toBe(false)
    expect('legacyTime' in item).toBe(false)
  })

  it.each([['9:5', '09:05'], ['9:05', '09:05'], ['09:5', '09:05'], ['23:59', '23:59'], [' 7:30 ', '07:30']])(
    'normalises the unambiguous time %j to %s',
    (time, start) => expect(only({ id: 'a', time }).start).toBe(start),
  )

  it.each(['tarde', '25:00', '9:60', '9h30', '9', '9:5:1', '24:00'])(
    'keeps the unparseable time %j verbatim as legacyTime and has no start',
    (time) => {
      const item = only({ id: 'a', time })
      expect(item.legacyTime).toBe(time)
      expect('start' in item).toBe(false)
      expect('time' in item).toBe(false)
    },
  )

  it('treats an empty time as no time at all', () => {
    const item = only({ id: 'a', time: '' })
    expect('start' in item || 'legacyTime' in item || 'time' in item).toBe(false)
  })

  it('preserves unknown fields on items and keeps note, date and done', () => {
    const item = only({ id: 'a', note: 'n', extra: { deep: 1 }, done: true, date: null })
    expect(item).toMatchObject({ id: 'a', note: 'n', extra: { deep: 1 }, done: true, date: null, createdAt: 1 })
  })

  it('handles an empty document', () => {
    expect(migrateV1(doc([]))).toEqual({ items: [], folders: [GENERAL_FOLDER] })
  })

  it('does not mutate its input', () => {
    const input = doc([v1Item({ id: 'a', time: '9:5' })])
    const copy = structuredClone(input)
    migrateV1(input)
    expect(input).toEqual(copy)
  })

  describe('order', () => {
    const orderOf = (items: { id: string; order?: number }[]) => Object.fromEntries(items.map((i) => [i.id, i.order]))

    it('numbers the untimed tasks of a day densely in the v1 display order', () => {
      const { items } = migrateV1(doc([
        v1Item({ id: 'low', priority: 'low', createdAt: 1 }),
        v1Item({ id: 'done-high', priority: 'high', done: true, createdAt: 2 }),
        v1Item({ id: 'high', priority: 'high', createdAt: 3 }),
        v1Item({ id: 'med-old', priority: 'medium', createdAt: 4 }),
        v1Item({ id: 'med-new', priority: 'medium', createdAt: 5 }),
      ]))
      expect(orderOf(items)).toEqual({ high: 0, 'med-old': 1, 'med-new': 2, low: 3, 'done-high': 4 })
    })

    it('gives timed tasks no order and numbers only the untimed ones, per day', () => {
      const { items } = migrateV1(doc([
        v1Item({ id: 'timed', time: '08:00', priority: 'high' }),
        v1Item({ id: 'u1', priority: 'high', createdAt: 2 }),
        v1Item({ id: 'u2', priority: 'low', createdAt: 3 }),
        v1Item({ id: 'other-day', date: '2026-11-25', createdAt: 4 }),
      ]))
      expect(orderOf(items)).toEqual({ timed: undefined, u1: 0, u2: 1, 'other-day': 0 })
    })

    it('a task whose time cannot be read counts as untimed and keeps its place in the v1 order', () => {
      const { items } = migrateV1(doc([
        v1Item({ id: 'plain', createdAt: 1 }),
        v1Item({ id: 'legacy', time: 'tarde', createdAt: 2 }),
      ]))
      // v1 showed a task with a time before one without.
      expect(orderOf(items)).toEqual({ legacy: 0, plain: 1 })
    })

    it('numbers the undated tasks as one group, keeping their relative order', () => {
      const { items } = migrateV1(doc([
        v1Item({ id: 'x', date: null, priority: 'low', createdAt: 1 }),
        v1Item({ id: 'y', date: null, priority: 'high', createdAt: 2 }),
      ]))
      expect(orderOf(items)).toEqual({ y: 0, x: 1 })
    })

    it('keeps the items in their original array positions', () => {
      const { items } = migrateV1(doc([v1Item({ id: 'z', priority: 'low' }), v1Item({ id: 'a', priority: 'high' })]))
      expect(items.map((i) => i.id)).toEqual(['z', 'a'])
    })
  })

  describe('invalid documents', () => {
    it.each([
      ['not an object', 'x'],
      ['null', null],
      ['wrong version', { version: 2, items: [] }],
      ['items missing', { version: 1 }],
      ['item without title', doc([{ id: 'a', date: null, done: false, createdAt: 1 }])],
      ['impossible date', doc([v1Item({ id: 'a', date: '2026-02-30' })])],
      ['duplicate ids', doc([v1Item({ id: 'a' }), v1Item({ id: 'a' })])],
      ['non-string time', doc([v1Item({ id: 'a', time: 930 })])],
    ])('throws for %s (never a partial migration)', (_n, bad) => {
      expect(() => migrateV1(bad)).toThrow()
    })
  })

  it('migrates 5 000 items quickly, keeping every task with a unique id', () => {
    const items = Array.from({ length: 5000 }, (_, n) =>
      v1Item({
        id: `t${n}`, date: `2026-11-${String((n % 28) + 1).padStart(2, '0')}`,
        priority: ['high', 'medium', 'low'][n % 3], createdAt: n, ...(n % 5 === 0 ? { time: '9:5' } : {}),
      }))
    const started = performance.now()
    const migrated = migrateV1(doc(items))
    const elapsedMs = performance.now() - started
    expect(migrated.items).toHaveLength(5000)
    expect(new Set(migrated.items.map((i) => i.id)).size).toBe(5000)
    expect(elapsedMs).toBeLessThan(500)
  })
})
