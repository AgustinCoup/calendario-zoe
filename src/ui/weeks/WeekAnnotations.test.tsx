import { render } from '@testing-library/react'
import { createLocalAnnotationStorage } from '../../annotations/annotationStorage'
import { makePostIt } from '../../annotations/fixtures'
import type { PostIt } from '../../annotations/types'
import { weeksFrom } from '../../domain/dates'
import { fakeStorage } from '../../test-utils/fakeStorage'
import { TIMELINE_RANGES } from './timelineLayout'
import { layoutFor } from '../../test-utils/weekGridHarness'
import type { Item } from '../../domain/types'
import { WeekAnnotations } from './WeekAnnotations'
import { computeWeekLayout, itemsByDay } from './weekLayout'

const DAY = TIMELINE_RANGES.day

// 2026-11 grid rows (no tasks: equal weights): 0 = Oct 26, 1 = Nov 2, 2 = Nov 9, 3 = Nov 16, 4 = Nov 23, 5 = Nov 30.
const SIXTH = 1 / 6
const rowCentre = (row: number) => (row + 0.5) * SIXTH

const storageWith = (notes: Record<string, PostIt[]>) => {
  const backing = fakeStorage()
  const storage = createLocalAnnotationStorage(backing)
  for (const [month, postits] of Object.entries(notes)) storage.save(month, { strokes: [], postits })
  return storage
}
const note = (id: string, row: number) => makePostIt(id, { y: rowCentre(row) - 0.02, h: 0.04 })

/** Drawn as WeekPane draws it: with the layout of the same weeks, tasks and hours as the rows under it. */
const annotations = (notes: Record<string, PostIt[]>, anchor: string, count: 1 | 2 | 3, items: Item[] = []) =>
  render(<WeekAnnotations storage={storageWith(notes)} weeks={weeksFrom(anchor, count)} items={items} layout={layoutFor(weeksFrom(anchor, count), items, DAY)} />)
const draw = (notes: Record<string, PostIt[]>, anchor: string, count: 1 | 2 | 3) => annotations(notes, anchor, count)

const bands = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.week-band')]
const textsOf = (band: HTMLElement) => [...band.querySelectorAll('textarea')].map((t) => (t as HTMLTextAreaElement).value)

describe('WeekAnnotations', () => {
  it('shows a note only over the week row of its own band', () => {
    const { container } = draw({ '2026-11': [note('on24', 4), note('on3', 1)] }, '2026-11-24', 2)
    const found = bands(container)
    expect(found.map((b) => b.dataset.week)).toEqual(['2026-11-23'])
    expect(found[0].querySelectorAll('[data-testid="postit"]')).toHaveLength(1)
    expect(found[0].querySelector('[data-postit-id="on24"]')).not.toBeNull()
    expect(container.querySelector('[data-postit-id="on3"]')).toBeNull()
  })

  it('maps the week of the 3rd to its own row and not to the week of the 24th', () => {
    const { container } = draw({ '2026-11': [note('on24', 4), note('on3', 1)] }, '2026-11-03', 1)
    expect(bands(container).map((b) => b.dataset.week)).toEqual(['2026-11-02'])
    expect(container.querySelector('[data-postit-id="on3"]')).not.toBeNull()
    expect(container.querySelector('[data-postit-id="on24"]')).toBeNull()
  })

  it('draws two months only in their own rows and columns', () => {
    // Week of Mon 30 Nov: Nov is its grid row 5 (Monday only); Dec is its grid row 0 (Tuesday to Sunday).
    const { container } = draw({ '2026-11': [note('nov', 5)], '2026-12': [note('dec', 0)] }, '2026-11-30', 1)
    const [nov, dec] = bands(container)
    expect([nov.dataset.month, nov.dataset.cols]).toEqual(['2026-11', '0-0'])
    expect([dec.dataset.month, dec.dataset.cols]).toEqual(['2026-12', '1-6'])
    expect(textsOf(nov)).toEqual(['hola'])
    expect(nov.querySelector('[data-postit-id="nov"]')).not.toBeNull()
    expect(dec.querySelector('[data-postit-id="dec"]')).not.toBeNull()
    expect(nov.querySelector('[data-postit-id="dec"]')).toBeNull()
    expect(nov.style.clipPath).toContain('inset(')
    expect(container.querySelectorAll('.week-annotations')).toHaveLength(1)
  })

  it('is read-only, inert and hidden from assistive technology, and draws nothing without notes', () => {
    const { container } = draw({ '2026-11': [note('a', 4)] }, '2026-11-24', 1)
    const root = container.querySelector('.week-annotations') as HTMLElement
    expect(root).toHaveAttribute('aria-hidden', 'true')
    expect(root).toHaveAttribute('inert')
    expect(root.querySelector('textarea')).toHaveAttribute('readonly')
    const empty = draw({}, '2026-11-24', 1)
    expect(empty.container.querySelectorAll('.week-band')).toHaveLength(0)
  })

  it('takes the band heights from the month layout engine: a busy row takes more of the height', () => {
    const busy = Array.from({ length: 4 }, (_, i) => ({ id: `t${i}`, title: 'x', date: '2026-11-24', folderId: 'general', done: false, createdAt: i }))
    const { container } = annotations({ '2026-11': [note('a', 4)] }, '2026-11-24', 1, busy)
    const top = Number((container.querySelector('.week-band') as HTMLElement).style.getPropertyValue('--band-top'))
    expect(top).toBeLessThan(4 * SIXTH) // the busy row is heavier than a sixth, so the rows above it are lighter
  })

  it('squeezes a band taller than its week row so the note stays inside the row, and never stretches a shorter one', () => {
    const busy = Array.from({ length: 4 }, (_, i) => ({ id: `t${i}`, title: 'x', date: '2026-11-24', folderId: 'general', done: false, createdAt: i }))
    const scaleOf = (count: 1 | 3) => {
      const { container } = annotations({ '2026-11': [note('a', 4)] }, '2026-11-24', count, busy)
      return Number((container.querySelector('.week-band') as HTMLElement).style.getPropertyValue('--band-scale'))
    }
    expect(scaleOf(1)).toBe(1)
    expect(scaleOf(3)).toBeLessThan(1)
    expect(scaleOf(3)).toBeGreaterThan(0)
  })
  describe('follows the week rows and columns sized by load (spec §6.2-6.3)', () => {
    const untimed = (id: string, date: string) => ({ id, title: 'x', date, folderId: 'general', done: false, createdAt: 1 })
    const busy = Array.from({ length: 4 }, (_, i) => untimed(`t${i}`, '2026-11-24'))
    // December 9th is in the third week row but outside the November grid: it changes the week rows only.
    const december = Array.from({ length: 12 }, (_, i) => ({ ...untimed(`d${i}`, '2026-12-09'), start: `08:${String(i * 5).padStart(2, '0')}`, durationMin: 5 }))
    const bandOf = (items: typeof busy, anchor = '2026-11-24', count: 1 | 3 = 3) =>
      annotations({ '2026-11': [note('a', 4), note('n', 5)] }, anchor, count, items).container

    it('lays its band rows out on the tracks of the week rows', () => {
      const container = bandOf([...busy, ...december])
      const { rowWeights, rowFloorsPx } = computeWeekLayout(weeksFrom('2026-11-24', 3), itemsByDay([...busy, ...december]), DAY)
      const rows = (container.querySelector('.week-bands') as HTMLElement).style.gridTemplateRows
      const shares = [...rows.matchAll(/([\d.]+)fr\)/g)].map((m) => Number(m[1]))
      expect(shares).toEqual(rowWeights.map((w) => Number(w.toFixed(2))))
      // The rows' floors too, split over the bands' own height (no day-name row above them, two gaps between three rows).
      // jsdom folds calc((100% - 6px) / 3) into `33.3333% - 2px`.
      expect([...rows.matchAll(/minmax\(min\(([\d.]+)px, 33\.3333% - 2px\)/g)].map((m) => Number(m[1]))).toEqual(rowFloorsPx)
      expect(shares[2]).toBeGreaterThan(shares[1])
    })

    it('squeezes a band to the share of its own row: a heavier row elsewhere leaves it less height', () => {
      const scale = (container: HTMLElement) => Number((container.querySelector('[data-week="2026-11-23"]') as HTMLElement).style.getPropertyValue('--band-scale'))
      const alone = scale(bandOf(busy))
      const shared = scale(bandOf([...busy, ...december]))
      expect(alone).toBeLessThan(1)
      expect(shared).toBeLessThan(alone)
    })

    it('cuts a week crossing two months at the real edge of its columns', () => {
      // Week of Mon 30 Nov: November owns Monday only. Three overlapping tasks widen Monday's column.
      const monday = ['10:00', '10:15', '10:30'].map((start, i) => ({ ...untimed(`m${i}`, '2026-11-30'), start, durationMin: 60 }))
      const right = (items: typeof busy) => Number(/inset\(0(?:px)? ([\d.]+)% 0(?:px)? 0%\)/.exec((bandOf(items, '2026-11-30', 1).querySelector('[data-month="2026-11"]') as HTMLElement).style.clipPath)?.[1])
      expect(right([])).toBeCloseTo((6 / 7) * 100, 2)
      expect(right(monday)).toBeLessThan((6 / 7) * 100 - 1)
    })
  })
})
