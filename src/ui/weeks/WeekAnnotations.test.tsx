import { render } from '@testing-library/react'
import { createLocalAnnotationStorage } from '../../annotations/annotationStorage'
import { makePostIt } from '../../annotations/fixtures'
import type { PostIt } from '../../annotations/types'
import { weeksFrom } from '../../domain/dates'
import { fakeStorage } from '../../test-utils/fakeStorage'
import { WeekAnnotations } from './WeekAnnotations'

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

const draw = (notes: Record<string, PostIt[]>, anchor: string, count: 1 | 2 | 3) =>
  render(<WeekAnnotations storage={storageWith(notes)} weeks={weeksFrom(anchor, count)} items={[]} />)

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
    const { container } = render(<WeekAnnotations storage={storageWith({ '2026-11': [note('a', 4)] })} weeks={weeksFrom('2026-11-24', 1)} items={busy} />)
    const top = Number((container.querySelector('.week-band') as HTMLElement).style.getPropertyValue('--band-top'))
    expect(top).toBeLessThan(4 * SIXTH) // the busy row is heavier than a sixth, so the rows above it are lighter
  })

  it('squeezes a band taller than its week row so the note stays inside the row, and never stretches a shorter one', () => {
    const busy = Array.from({ length: 4 }, (_, i) => ({ id: `t${i}`, title: 'x', date: '2026-11-24', folderId: 'general', done: false, createdAt: i }))
    const scaleOf = (count: 1 | 3) => {
      const { container } = render(<WeekAnnotations storage={storageWith({ '2026-11': [note('a', 4)] })} weeks={weeksFrom('2026-11-24', count)} items={busy} />)
      return Number((container.querySelector('.week-band') as HTMLElement).style.getPropertyValue('--band-scale'))
    }
    expect(scaleOf(1)).toBe(1)
    expect(scaleOf(3)).toBeLessThan(1)
    expect(scaleOf(3)).toBeGreaterThan(0)
  })
})
