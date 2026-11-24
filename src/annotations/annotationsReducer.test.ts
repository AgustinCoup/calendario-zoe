import { deepFreeze } from '../test-utils/deepFreeze'
import { annotationsReducer, createEmptyAnnotations } from './annotationsReducer'
import { makePostIt, makeStroke } from './fixtures'
import {
  MAX_POINTS_PER_STROKE, MAX_POSTITS_PER_MONTH, MAX_POSTIT_TEXT, MAX_STROKES_PER_MONTH, MIN_POSTIT_SIZE,
} from './validation'
import type { MonthAnnotations, Stroke } from './types'

const empty = (): MonthAnnotations => deepFreeze(createEmptyAnnotations())

describe('annotationsReducer strokes', () => {
  it('adds a stroke without mutating the input', () => {
    const state = empty()
    const next = annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('a') })
    expect(next.strokes).toEqual([makeStroke('a')])
    expect(state.strokes).toEqual([])
  })

  it('removes a stroke by id', () => {
    const state = deepFreeze({ strokes: [makeStroke('a'), makeStroke('b')], postits: [] })
    expect(annotationsReducer(state, { type: 'removeStroke', id: 'a' }).strokes.map((s) => s.id)).toEqual(['b'])
  })

  it('returns the same state for an unknown stroke id', () => {
    const state = empty()
    expect(annotationsReducer(state, { type: 'removeStroke', id: 'zzz' })).toBe(state)
  })

  it('removeStrokes removes all listed strokes in one change without mutating', () => {
    const state = deepFreeze({ strokes: [makeStroke('a'), makeStroke('b'), makeStroke('c')], postits: [] })
    const next = annotationsReducer(state, { type: 'removeStrokes', ids: ['a', 'c', 'a'] })
    expect(next.strokes.map((s) => s.id)).toEqual(['b'])
    expect(state.strokes).toHaveLength(3)
  })

  it('removeStrokes ignores unknown ids and removes the known ones', () => {
    const state = deepFreeze({ strokes: [makeStroke('a'), makeStroke('b')], postits: [] })
    expect(annotationsReducer(state, { type: 'removeStrokes', ids: ['zzz', 'b'] }).strokes.map((s) => s.id)).toEqual(['a'])
  })

  it('removeStrokes returns the same state for an empty or entirely unknown list', () => {
    const state = deepFreeze({ strokes: [makeStroke('a')], postits: [] })
    expect(annotationsReducer(state, { type: 'removeStrokes', ids: [] })).toBe(state)
    expect(annotationsReducer(state, { type: 'removeStrokes', ids: ['x', 'y'] })).toBe(state)
  })

  it('rejects a duplicate stroke id', () => {
    const state = deepFreeze({ strokes: [makeStroke('a')], postits: [] })
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('a') })).toBe(state)
  })

  it('rejects a stroke with no points', () => {
    const state = empty()
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('a', 0) })).toBe(state)
  })

  it('accepts a 1-point stroke and exactly the point cap, rejects one more', () => {
    const state = empty()
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('a', 1) })).not.toBe(state)
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('b', MAX_POINTS_PER_STROKE) })).not.toBe(state)
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('c', MAX_POINTS_PER_STROKE + 1) })).toBe(state)
  })

  it.each([
    ['NaN', { x: NaN, y: 0 }],
    ['Infinity', { x: Infinity, y: 0 }],
    ['out of range', { x: 1.01, y: 0 }],
    ['negative', { x: 0, y: -0.1 }],
  ])('rejects a stroke with a %s coordinate', (_n, point) => {
    const state = empty()
    const stroke = makeStroke('a', 2)
    expect(annotationsReducer(state, { type: 'addStroke', stroke: { ...stroke, points: [stroke.points[0], point] } })).toBe(state)
  })

  it('rejects an unknown color or width', () => {
    const state = empty()
    const badColor = { ...makeStroke('a'), color: 'pink' } as unknown as Stroke
    const badWidth = { ...makeStroke('b'), width: 'huge' } as unknown as Stroke
    expect(annotationsReducer(state, { type: 'addStroke', stroke: badColor })).toBe(state)
    expect(annotationsReducer(state, { type: 'addStroke', stroke: badWidth })).toBe(state)
  })

  it('rejects strokes beyond the per-month limit', () => {
    const strokes = Array.from({ length: MAX_STROKES_PER_MONTH }, (_, i) => makeStroke(`s${i}`, 1))
    const state = deepFreeze({ strokes, postits: [] })
    expect(annotationsReducer(state, { type: 'addStroke', stroke: makeStroke('extra') })).toBe(state)
  })

  it('stores a copy so later mutation of the caller object cannot change the state', () => {
    const stroke = makeStroke('a')
    const next = annotationsReducer(empty(), { type: 'addStroke', stroke })
    stroke.points[0].x = 0.99
    expect(next.strokes[0].points[0].x).not.toBe(0.99)
  })
})

describe('annotationsReducer post-its', () => {
  const withPostIt = () => deepFreeze({ strokes: [], postits: [makePostIt('p')] })

  it('adds, updates and removes without mutating', () => {
    const added = annotationsReducer(empty(), { type: 'addPostIt', postit: makePostIt('p') })
    expect(added.postits).toEqual([makePostIt('p')])
    const frozen = deepFreeze(added)
    const updated = annotationsReducer(frozen, { type: 'updatePostIt', id: 'p', patch: { text: 'nuevo', x: 0.5 } })
    expect(updated.postits[0]).toEqual({ ...makePostIt('p'), text: 'nuevo', x: 0.5 })
    expect(frozen.postits[0].text).toBe('hola')
    expect(annotationsReducer(deepFreeze(updated), { type: 'removePostIt', id: 'p' }).postits).toEqual([])
  })

  it('returns the same state for an unknown id on update and remove', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'zzz', patch: { text: 'x' } })).toBe(state)
    expect(annotationsReducer(state, { type: 'removePostIt', id: 'zzz' })).toBe(state)
  })

  it('rejects a duplicate post-it id', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('p') })).toBe(state)
  })

  it('rejects post-its beyond the per-month limit', () => {
    const postits = Array.from({ length: MAX_POSTITS_PER_MONTH }, (_, i) => makePostIt(`p${i}`))
    const state = deepFreeze({ strokes: [], postits })
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('extra') })).toBe(state)
  })

  it('trims text longer than 500 characters on add and update', () => {
    const long = 'a'.repeat(MAX_POSTIT_TEXT + 50)
    const added = annotationsReducer(empty(), { type: 'addPostIt', postit: makePostIt('p', { text: long }) })
    expect(added.postits[0].text).toHaveLength(MAX_POSTIT_TEXT)
    const updated = annotationsReducer(withPostIt(), { type: 'updatePostIt', id: 'p', patch: { text: long } })
    expect(updated.postits[0].text).toHaveLength(MAX_POSTIT_TEXT)
  })

  it('does not split a surrogate pair when trimming', () => {
    const text = 'a'.repeat(MAX_POSTIT_TEXT - 1) + '\u{1F600}'
    const added = annotationsReducer(empty(), { type: 'addPostIt', postit: makePostIt('p', { text }) })
    expect(added.postits[0].text).toBe('a'.repeat(MAX_POSTIT_TEXT - 1))
  })

  it('ignores an id inside the patch', () => {
    const next = annotationsReducer(withPostIt(), {
      type: 'updatePostIt', id: 'p', patch: { id: 'hacked', text: 'ok' } as never,
    })
    expect(next.postits[0].id).toBe('p')
    expect(next.postits[0].text).toBe('ok')
  })

  it('clamps position and size on update', () => {
    const next = annotationsReducer(withPostIt(), {
      type: 'updatePostIt', id: 'p', patch: { x: -3, y: 9, w: 0, h: 5 },
    })
    expect(next.postits[0]).toMatchObject({ x: 0, y: 1, w: MIN_POSTIT_SIZE, h: 1 })
  })

  it('rejects a non-finite patch value (same state)', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: { x: NaN } })).toBe(state)
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: { w: Infinity } })).toBe(state)
  })

  it('returns the same state when the patch changes nothing', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: { text: 'hola' } })).toBe(state)
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: {} })).toBe(state)
  })

  it('ignores undefined values in a patch', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: { text: undefined } })).toBe(state)
  })

  it('rejects an invalid post-it on add (w<=0, bad color, NaN)', () => {
    const state = empty()
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('p', { w: 0 }) })).toBe(state)
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('p', { h: -1 }) })).toBe(state)
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('p', { x: NaN }) })).toBe(state)
    expect(annotationsReducer(state, { type: 'addPostIt', postit: makePostIt('p', { color: 'red' as never }) })).toBe(state)
  })

  it('clamps an out-of-range but finite post-it on add', () => {
    const next = annotationsReducer(empty(), { type: 'addPostIt', postit: makePostIt('p', { x: 4, w: 0.0001 }) })
    expect(next.postits[0]).toMatchObject({ x: 1, w: MIN_POSTIT_SIZE })
  })

  it('rejects a string coordinate in a patch (no coercion)', () => {
    const state = withPostIt()
    expect(annotationsReducer(state, { type: 'updatePostIt', id: 'p', patch: { x: '0.5' as never } })).toBe(state)
  })
})

describe('annotationsReducer point precision', () => {
  it('rounds stroke points to POINT_DECIMALS decimals', () => {
    const stroke = { ...makeStroke('a', 1), points: [{ x: 0.123456789, y: 0.99999 }] }
    const next = annotationsReducer(empty(), { type: 'addStroke', stroke })
    expect(next.strokes[0].points[0]).toEqual({ x: 0.1235, y: 1 })
  })

  it('keeps unknown extra keys but never lets them override validated fields', () => {
    const stroke = { ...makeStroke('a'), extra: 7 } as Stroke
    const next = annotationsReducer(empty(), { type: 'addStroke', stroke })
    expect((next.strokes[0] as unknown as { extra: number }).extra).toBe(7)
    expect(next.strokes[0].id).toBe('a')
  })
})
