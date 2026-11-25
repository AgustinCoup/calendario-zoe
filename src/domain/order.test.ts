import { describe, it, expect } from 'vitest'
import { reorderInDay, sortItems } from './order'
import type { Item } from './types'

const mk = (o: Partial<Item> & { id: string }): Item => ({
  title: o.id, date: '2026-11-24', folderId: 'general', done: false, createdAt: 0, ...o,
})

describe('sortItems', () => {
  it('orders by start time, no time last, then createdAt', () => {
    const r = sortItems([
      mk({ id: 'none', createdAt: 1 }),
      mk({ id: 'late', start: '15:00', createdAt: 2 }),
      mk({ id: 'early', start: '09:00', createdAt: 3 }),
      mk({ id: 'none0', createdAt: 0 }),
    ])
    expect(r.map((i) => i.id)).toEqual(['early', 'late', 'none0', 'none'])
  })
  it('orders the untimed tasks by their manual order; those without one come last, by createdAt', () => {
    const r = sortItems([
      mk({ id: 'c', order: 2, createdAt: 1 }),
      mk({ id: 'a', order: 0, createdAt: 3 }),
      mk({ id: 'b', order: 1, createdAt: 2 }),
      mk({ id: 'legacy', createdAt: 0 }),
      mk({ id: 'legacy2', createdAt: 9 }),
    ])
    expect(r.map((i) => i.id)).toEqual(['a', 'b', 'c', 'legacy', 'legacy2'])
  })
  it('puts finished items at the end of their own group, not of the whole day', () => {
    const r = sortItems([
      mk({ id: 'u-done', done: true, order: 0 }),
      mk({ id: 'u', order: 1 }),
      mk({ id: 't-done', done: true, start: '08:00' }),
      mk({ id: 't', start: '10:00' }),
    ])
    expect(r.map((i) => i.id)).toEqual(['t', 't-done', 'u', 'u-done'])
  })
  it('breaks ties of equal start times by createdAt', () => {
    const r = sortItems([mk({ id: 'b', start: '09:00', createdAt: 5 }), mk({ id: 'a', start: '09:00', createdAt: 2 })])
    expect(r.map((i) => i.id)).toEqual(['a', 'b'])
  })
  it('does not mutate the input', () => {
    const input = [mk({ id: 'm', createdAt: 2 }), mk({ id: 'h', createdAt: 1 })]
    sortItems(input)
    expect(input.map((i) => i.id)).toEqual(['m', 'h'])
  })
})

describe('reorderInDay', () => {
  const DAY = '2026-11-24'
  const day = [
    mk({ id: 'timed', start: '09:00' }),
    mk({ id: 'a', order: 0 }),
    mk({ id: 'b', order: 1 }),
    mk({ id: 'c', order: 2 }),
    mk({ id: 'done', order: 3, done: true }),
    mk({ id: 'other', date: '2026-11-25', order: 0 }),
  ]

  it('puts the moved task before the given one with dense orders for the whole day', () => {
    expect(reorderInDay(day, DAY, 'c', 'a')).toEqual({ type: 'reorder', ids: ['c', 'a', 'b', 'done'] })
  })
  it('moves to the end with a null reference', () => {
    expect(reorderInDay(day, DAY, 'a', null)).toEqual({ type: 'reorder', ids: ['b', 'c', 'a', 'done'] })
    expect(reorderInDay(day, DAY, 'c', null)).toBeNull()
  })
  it('does nothing when the position does not change', () => {
    expect(reorderInDay(day, DAY, 'b', 'c')).toBeNull()
    expect(reorderInDay(day, DAY, 'a', 'a')).toBeNull()
    expect(reorderInDay(day, DAY, 'a', 'b')).toBeNull()
  })
  it('does not reorder timed or finished tasks, nor use them or other days as references', () => {
    expect(reorderInDay(day, DAY, 'timed', 'a')).toBeNull()
    expect(reorderInDay(day, DAY, 'done', 'a')).toBeNull()
    expect(reorderInDay(day, DAY, 'c', 'timed')).toBeNull()
    expect(reorderInDay(day, DAY, 'c', 'other')).toBeNull()
    expect(reorderInDay(day, DAY, 'other', 'a')).toBeNull()
    expect(reorderInDay(day, DAY, 'nope', 'a')).toBeNull()
  })
  it('numbers tasks without an order after the ordered ones, then by createdAt', () => {
    const legacy = [mk({ id: 'l1', createdAt: 1 }), mk({ id: 'o', order: 0, createdAt: 5 }), mk({ id: 'l2', createdAt: 2 })]
    expect(reorderInDay(legacy, DAY, 'l2', 'o')).toEqual({ type: 'reorder', ids: ['l2', 'o', 'l1'] })
  })
  it('works for the undated group', () => {
    const undated = [mk({ id: 'x', date: null, order: 0 }), mk({ id: 'y', date: null, order: 1 })]
    expect(reorderInDay(undated, null, 'y', 'x')).toEqual({ type: 'reorder', ids: ['y', 'x'] })
  })
})
