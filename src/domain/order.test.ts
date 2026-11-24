import { describe, it, expect } from 'vitest'
import { sortItems } from './order'
import type { Item } from './types'

const mk = (o: Partial<Item> & { id: string }): Item => ({
  title: o.id, date: '2026-11-24', priority: 'medium', done: false, createdAt: 0, ...o,
})

describe('sortItems', () => {
  it('puts high before medium', () => {
    const r = sortItems([mk({ id: 'm' }), mk({ id: 'h', priority: 'high' })])
    expect(r.map((i) => i.id)).toEqual(['h', 'm'])
  })
  it('orders same priority by time, no time last, then createdAt', () => {
    const r = sortItems([
      mk({ id: 'none', createdAt: 1 }),
      mk({ id: 'late', time: '15:00', createdAt: 2 }),
      mk({ id: 'early', time: '09:00', createdAt: 3 }),
      mk({ id: 'none0', createdAt: 0 }),
    ])
    expect(r.map((i) => i.id)).toEqual(['early', 'late', 'none0', 'none'])
  })
  it('puts finished items after unfinished ones', () => {
    const r = sortItems([mk({ id: 'dh', priority: 'high', done: true }), mk({ id: 'm' })])
    expect(r.map((i) => i.id)).toEqual(['m', 'dh'])
  })
  it('does not mutate the input', () => {
    const input = [mk({ id: 'm' }), mk({ id: 'h', priority: 'high' })]
    sortItems(input)
    expect(input.map((i) => i.id)).toEqual(['m', 'h'])
  })
})
