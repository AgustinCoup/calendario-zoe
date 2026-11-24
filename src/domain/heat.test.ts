import { describe, it, expect } from 'vitest'
import { heatOf, PRIORITY_WEIGHT } from './heat'
import type { Item } from './types'

const mk = (o: Partial<Item> = {}): Item => ({
  id: 'x', title: 'x', date: '2026-11-24', priority: 'high', done: false, createdAt: 0, ...o,
})

describe('heatOf', () => {
  it('is 0 for no items', () => expect(heatOf([])).toBe(0))
  it('one high item = 1.4/3.4', () => expect(heatOf([mk()])).toBeCloseTo(1.4 / 3.4))
  it('caps at 1', () => expect(heatOf([mk(), mk(), mk()])).toBe(1))
  it('finished items contribute 0', () => expect(heatOf([mk({ done: true })])).toBe(0))
  it('has the specified weights', () =>
    expect(PRIORITY_WEIGHT).toEqual({ high: 1.4, medium: 1, low: 0.7 }))
})
