import { describe, it, expect } from 'vitest'
import { effectiveHeat, heatOf, PROXIMITY_HEAT_SHARE } from './heat'
import type { Item } from './types'

const mk = (o: Partial<Item> = {}): Item => ({
  id: 'x', title: 'x', date: '2026-11-24', folderId: 'general', done: false, createdAt: 0, ...o,
})

describe('heatOf', () => {
  it('is 0 for no items', () => expect(heatOf([])).toBe(0))
  it('one pending item = 1/3.4', () => expect(heatOf([mk()])).toBeCloseTo(1 / 3.4))
  it('caps at 1', () => expect(heatOf([mk(), mk(), mk(), mk()])).toBe(1))
  it('finished items contribute 0', () => expect(heatOf([mk({ done: true })])).toBe(0))
  it('weighs every pending item the same (priorities no longer exist)', () =>
    expect(heatOf([mk(), mk({ folderId: 'work' })])).toBeCloseTo(2 / 3.4))
})

describe('effectiveHeat', () => {
  it('is the load heat when the date is far away', () => expect(effectiveHeat(0.3, 0)).toBe(0.3))
  it('adds half of the proximity on top of the load', () => expect(effectiveHeat(0.2, 1)).toBeCloseTo(0.2 + PROXIMITY_HEAT_SHARE))
  it('saturates at 1', () => expect(effectiveHeat(0.9, 1)).toBe(1))
  it('never gets cooler as the date approaches', () => {
    for (const heat of [0, 0.2, 0.5, 0.9]) {
      let previous = -1
      for (let p = 0; p <= 1.0001; p += 0.05) {
        const value = effectiveHeat(heat, p)
        expect(value).toBeGreaterThanOrEqual(previous)
        previous = value
      }
    }
  })
})
