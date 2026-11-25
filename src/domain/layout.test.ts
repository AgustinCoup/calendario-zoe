import { describe, expect, it } from 'vitest'
import type { Item } from './types'
import { computeLayout, estimateLines } from './layout'

const COLS = 7
const ROWS = 6

const item = (note?: string, over: Partial<Item> = {}): Item => ({
  id: Math.random().toString(36).slice(2),
  title: 't',
  note,
  date: null,
  folderId: 'general',
  done: false,
  createdAt: 0,
  ...over,
})

const grid = (fill: Record<number, Item[]> = {}): Item[][] =>
  Array.from({ length: COLS * ROWS }, (_, i) => fill[i] ?? [])

describe('estimateLines', () => {
  it('returns 0 without note and at least 1 with note', () => {
    expect(estimateLines(undefined, 1)).toBe(0)
    expect(estimateLines('', 1)).toBe(0)
    expect(estimateLines('a', 1)).toBe(1)
  })
  it('uses ceil(len / (30 * span))', () => {
    expect(estimateLines('a'.repeat(61), 1)).toBe(3)
    expect(estimateLines('a'.repeat(61), 3)).toBe(1)
  })
})

describe('computeLayout', () => {
  it('handles an empty grid', () => {
    const l = computeLayout(grid())
    expect(l.rowWeights).toEqual(Array(ROWS).fill(0.45))
    expect(l.colWeights).toEqual(Array(COLS).fill(1))
    expect(l.spans.every((s) => s === 1)).toBe(true)
    expect(l.hidden.every((h) => !h)).toBe(true)
  })

  it('extends a long note over two empty neighbours to the right', () => {
    const l = computeLayout(grid({ 8: [item('a'.repeat(71))] }))
    expect(l.spans[8]).toBe(3)
    expect(l.hidden[9]).toBe(true)
    expect(l.hidden[10]).toBe(true)
    expect(l.hidden[11]).toBe(false)
  })

  it('does not extend when the next cell has an item', () => {
    const l = computeLayout(grid({ 8: [item('a'.repeat(71))], 9: [item()] }))
    expect(l.spans[8]).toBe(1)
  })

  it('does not cross rows', () => {
    const l = computeLayout(grid({ 6: [item('a'.repeat(71))] }))
    expect(l.spans[6]).toBe(1)
    expect(l.hidden[7]).toBe(false)
  })

  it('lets the left cell claim a single shared empty day', () => {
    const long = 'a'.repeat(71)
    const l = computeLayout(grid({ 11: [item(long)], 13: [item(long)] }))
    expect(l.spans[11]).toBe(2)
    expect(l.hidden[12]).toBe(true)
    expect(l.spans[13]).toBe(1)
  })

  it('does not extend a note of exactly 70 characters', () => {
    const l = computeLayout(grid({ 8: [item('a'.repeat(70))] }))
    expect(l.spans[8]).toBe(1)
  })

  it('treats a finished item as non-empty', () => {
    const l = computeLayout(
      grid({ 8: [item('a'.repeat(71))], 9: [item(undefined, { done: true })] }),
    )
    expect(l.spans[8]).toBe(1)
  })

  it('truncates a span at the end of the row instead of wrapping to the next', () => {
    const l = computeLayout(grid({ 12: [item('a'.repeat(71))] })) // column 5: only column 6 is left in the row
    expect(l.spans[12]).toBe(2)
    expect(l.hidden[13]).toBe(true)
    expect(l.hidden[14]).toBe(false)
  })

  it('weighs the row of a spanning 71-character note by its resolved span (1.3325)', () => {
    const l = computeLayout(grid({ 8: [item('a'.repeat(71))] })) // span 3: one line, need 1.1 + 0.75
    expect(l.spans[8]).toBe(3)
    expect(l.rowWeights[1]).toBeCloseTo(1.3325, 4)
  })

  it('weighs rows and columns by content', () => {
    const l = computeLayout(grid({ 0: [item('short'), item('short')], 8: [item('short')] }))
    expect(l.rowWeights[0]).toBeGreaterThan(l.rowWeights[1])
    expect(l.rowWeights[2]).toBe(0.45)
    expect(l.colWeights[0]).toBe(1.45)
    expect(l.colWeights[1]).toBe(1.45)
    expect(l.colWeights[2]).toBe(1)
  })
})
