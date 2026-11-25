import { describe, it, expect } from 'vitest'
import { sortItems } from './order'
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
  it('puts finished items after unfinished ones', () => {
    const r = sortItems([mk({ id: 'd', done: true, createdAt: 0 }), mk({ id: 'm', createdAt: 1 })])
    expect(r.map((i) => i.id)).toEqual(['m', 'd'])
  })
  it('does not mutate the input', () => {
    const input = [mk({ id: 'm', createdAt: 2 }), mk({ id: 'h', createdAt: 1 })]
    sortItems(input)
    expect(input.map((i) => i.id)).toEqual(['m', 'h'])
  })
})
