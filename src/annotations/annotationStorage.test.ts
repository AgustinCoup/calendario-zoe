import { fakeStorage } from '../test-utils/fakeStorage'
import { createLocalAnnotationStorage } from './annotationStorage'
import { makePostIt, makeStroke } from './fixtures'
import { MAX_POINTS_PER_STROKE, MAX_POSTIT_TEXT, POINT_DECIMALS } from './validation'

const STROKE_SIZE_BUDGET_CHARS = 130_000 // ~26 chars per point at 4 decimals
import type { MonthAnnotations } from './types'

const MONTH = '2026-11'
const KEY = `calendario-zoe:notes:v1:${MONTH}`
const doc: MonthAnnotations = { strokes: [makeStroke('s')], postits: [makePostIt('p')] }

function seeded(document: unknown) {
  const s = fakeStorage()
  s.setItem(KEY, typeof document === 'string' ? document : JSON.stringify(document))
  return { s, st: createLocalAnnotationStorage(s) }
}

describe('createLocalAnnotationStorage', () => {
  it('returns empty when nothing is stored', () => {
    expect(createLocalAnnotationStorage(fakeStorage()).load(MONTH)).toEqual({ status: 'empty' })
  })

  it('round-trips a month under its own versioned key', () => {
    const s = fakeStorage()
    const st = createLocalAnnotationStorage(s)
    expect(st.save(MONTH, doc)).toEqual({ ok: true })
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 1, ...doc })
    expect(st.load(MONTH)).toEqual({ status: 'ok', data: doc })
    expect(st.load('2026-12')).toEqual({ status: 'empty' })
  })

  it('honours a custom prefix', () => {
    const s = fakeStorage()
    createLocalAnnotationStorage(s, 'x:').save(MONTH, doc)
    expect(s.getItem(`x:${MONTH}`)).not.toBeNull()
  })

  it('round-trips a 1-point and a 5000-point stroke identically', () => {
    const data: MonthAnnotations = {
      strokes: [makeStroke('one', 1), makeStroke('many', MAX_POINTS_PER_STROKE)],
      postits: [],
    }
    const st = createLocalAnnotationStorage(fakeStorage())
    st.save(MONTH, data)
    expect(st.load(MONTH)).toEqual({ status: 'ok', data })
  })

  it('handles a month document of about 1 MB', () => {
    const strokes = Array.from({ length: 10 }, (_, i) => makeStroke(`s${i}`, MAX_POINTS_PER_STROKE))
    const s = fakeStorage()
    const st = createLocalAnnotationStorage(s)
    st.save(MONTH, { strokes, postits: [] })
    expect(s.getItem(KEY)!.length).toBeGreaterThan(900_000)
    expect(st.load(MONTH)).toEqual({ status: 'ok', data: { strokes, postits: [] } })
  })

  it('flags invalid JSON as corrupt and backs it up without touching the original', () => {
    const { s, st } = seeded('{not json')
    const result = st.load(MONTH)
    expect(result).toEqual({ status: 'corrupt', raw: '{not json' })
    expect(st.backupCorrupt('{not json', MONTH)).toBe(true)
    expect(s.getItem(KEY)).toBe('{not json')
    expect(s.getItem(`${KEY}:corrupt-backup`)).toBe('{not json')
  })

  it.each([
    ['unknown version', { version: 2, strokes: [], postits: [] }],
    ['missing postits', { version: 1, strokes: [] }],
    ['not an object', [1, 2]],
    ['duplicate stroke ids', { version: 1, strokes: [makeStroke('a'), makeStroke('a')], postits: [] }],
    ['duplicate post-it ids', { version: 1, strokes: [], postits: [makePostIt('a'), makePostIt('a')] }],
    ['unknown color', { version: 1, strokes: [{ ...makeStroke('a'), color: 'pink' }], postits: [] }],
    ['unknown width', { version: 1, strokes: [{ ...makeStroke('a'), width: 'huge' }], postits: [] }],
    ['coordinate out of range', { version: 1, strokes: [{ ...makeStroke('a'), points: [{ x: 2, y: 0 }] }], postits: [] }],
    ['null coordinate (NaN serialised)', { version: 1, strokes: [{ ...makeStroke('a'), points: [{ x: null, y: 0 }] }], postits: [] }],
    ['empty stroke', { version: 1, strokes: [makeStroke('a', 0)], postits: [] }],
    ['too many points', { version: 1, strokes: [makeStroke('a', MAX_POINTS_PER_STROKE + 1)], postits: [] }],
    ['wrong type for text', { version: 1, strokes: [], postits: [{ ...makePostIt('a'), text: 5 }] }],
    ['post-it w = 0', { version: 1, strokes: [], postits: [makePostIt('a', { w: 0 })] }],
    ['post-it h < 0', { version: 1, strokes: [], postits: [makePostIt('a', { h: -0.2 })] }],
    ['post-it unknown color', { version: 1, strokes: [], postits: [{ ...makePostIt('a'), color: 'red' }] }],
  ])('flags %s as corrupt', (_name, bad) => {
    expect(seeded(bad).st.load(MONTH).status).toBe('corrupt')
  })

  it('trims over-long post-it text and clamps finite geometry on load', () => {
    const long = makePostIt('a', { text: 'z'.repeat(MAX_POSTIT_TEXT + 10), x: 5, y: -5 })
    const result = seeded({ version: 1, strokes: [], postits: [long] }).st.load(MONTH)
    if (result.status !== 'ok') throw new Error('expected ok')
    expect(result.data.postits[0].text).toHaveLength(MAX_POSTIT_TEXT)
    expect(result.data.postits[0]).toMatchObject({ x: 1, y: 0 })
  })

  it('reports unavailable when reading throws', () => {
    const s = fakeStorage({ getItem: () => { throw new Error('denied') } })
    expect(createLocalAnnotationStorage(s).load(MONTH)).toEqual({ status: 'unavailable' })
  })

  it('reports quota when setItem throws QuotaExceededError', () => {
    const s = fakeStorage({ setItem: () => { throw new DOMException('full', 'QuotaExceededError') } })
    expect(createLocalAnnotationStorage(s).save(MONTH, doc)).toEqual({ ok: false, reason: 'quota' })
  })

  it('reports unavailable when setItem throws another error', () => {
    const s = fakeStorage({ setItem: () => { throw new Error('denied') } })
    expect(createLocalAnnotationStorage(s).save(MONTH, doc)).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('does not crash at construction or use when window.localStorage is blocked', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      const st = createLocalAnnotationStorage()
      expect(st.load(MONTH)).toEqual({ status: 'unavailable' })
      expect(st.save(MONTH, doc)).toEqual({ ok: false, reason: 'unavailable' })
      expect(st.backupCorrupt('x')).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })

  it('backupCorrupt returns true when stored and false when it fails', () => {
    expect(createLocalAnnotationStorage(fakeStorage()).backupCorrupt('raw')).toBe(true)
    const full = fakeStorage({ setItem: () => { throw new Error('x') } })
    expect(createLocalAnnotationStorage(full).backupCorrupt('raw')).toBe(false)
  })

  it('keeps one backup per distinct corruption and never overwrites an earlier one', () => {
    const s = fakeStorage()
    const st = createLocalAnnotationStorage(s)
    st.backupCorrupt('first')
    st.backupCorrupt('first')
    st.backupCorrupt('second')
    st.backupCorrupt('third')
    const copies = [...Array(s.length).keys()].map((i) => s.getItem(s.key(i)!))
    expect(copies.sort()).toEqual(['first', 'second', 'third'])
    expect(new Set([...Array(s.length).keys()].map((i) => s.key(i))).size).toBe(3)
  })

  it('rejects a malformed month key deterministically', () => {
    const st = createLocalAnnotationStorage(fakeStorage())
    expect(st.load('../evil')).toEqual({ status: 'unavailable' })
    expect(st.save('2026-13', doc)).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('rounds and keeps a realistic 5000-point stroke within the size budget', () => {
    let seed = 42
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const raw = { ...makeStroke('r', 0), points: Array.from({ length: MAX_POINTS_PER_STROKE }, () => ({ x: random(), y: random() })) }
    const s = fakeStorage()
    const st = createLocalAnnotationStorage(s)
    s.setItem(KEY, JSON.stringify({ version: 1, strokes: [raw], postits: [] }))
    const loaded = st.load(MONTH)
    if (loaded.status !== 'ok') throw new Error('expected ok')
    const round = (v: number) => Math.round(v * 10 ** POINT_DECIMALS) / 10 ** POINT_DECIMALS
    expect(loaded.data.strokes[0].points).toEqual(raw.points.map((p) => ({ x: round(p.x), y: round(p.y) })))
    st.save(MONTH, loaded.data)
    expect(s.getItem(KEY)!.length).toBeLessThan(STROKE_SIZE_BUDGET_CHARS)
    expect(st.load(MONTH)).toEqual(loaded)
  })

  it('keeps unknown fields on the document, a stroke and a post-it through load and save', () => {
    const document = {
      version: 1,
      futureDoc: { a: 1 },
      strokes: [{ ...makeStroke('s', 2), pressure: [1, 2] }],
      postits: [{ ...makePostIt('p'), rotation: 12 }],
    }
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify(document))
    const st = createLocalAnnotationStorage(s)
    const loaded = st.load(MONTH)
    if (loaded.status !== 'ok') throw new Error('expected ok')
    st.save(MONTH, loaded.data)
    expect(JSON.parse(s.getItem(KEY)!)).toEqual(document)
  })
})
