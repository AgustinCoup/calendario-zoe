import { createHistory } from './history'

describe('createHistory', () => {
  it('undo and redo on an empty history return null', () => {
    const h = createHistory<number>()
    expect(h.undo(1)).toBeNull()
    expect(h.redo(1)).toBeNull()
    expect(h.canUndo()).toBe(false)
    expect(h.canRedo()).toBe(false)
  })

  it('undoes and redoes through the snapshots', () => {
    const h = createHistory<number>()
    h.push(1) // state before the change 1 -> 2
    h.push(2)
    expect(h.canUndo()).toBe(true)
    expect(h.undo(3)).toBe(2)
    expect(h.canRedo()).toBe(true)
    expect(h.undo(2)).toBe(1)
    expect(h.redo(1)).toBe(2)
    expect(h.redo(2)).toBe(3)
    expect(h.redo(3)).toBeNull()
  })

  it('push after an undo discards the redo stack', () => {
    const h = createHistory<number>()
    h.push(1)
    h.undo(2)
    expect(h.canRedo()).toBe(true)
    h.push(1)
    expect(h.canRedo()).toBe(false)
    expect(h.redo(5)).toBeNull()
  })

  it('remembers only the last `limit` states', () => {
    const h = createHistory<number>(3)
    for (const n of [1, 2, 3, 4, 5]) h.push(n)
    expect(h.undo(6)).toBe(5)
    expect(h.undo(5)).toBe(4)
    expect(h.undo(4)).toBe(3)
    expect(h.undo(3)).toBeNull()
  })

  it('also bounds the history when redoing back', () => {
    const h = createHistory<number>(2)
    h.push(1)
    h.push(2)
    h.undo(3)
    h.undo(2)
    expect(h.redo(1)).toBe(2)
    expect(h.redo(2)).toBe(3)
    expect(h.undo(3)).toBe(2)
  })

  it('defaults to 100 states', () => {
    const h = createHistory<number>()
    for (let i = 0; i < 150; i++) h.push(i)
    let steps = 0
    while (h.undo(0) !== null) steps++
    expect(steps).toBe(100)
  })

  it.each([0, -1, 1.5, NaN])('rejects an invalid limit %s', (limit) => {
    expect(() => createHistory(limit)).toThrow(RangeError)
  })
})
