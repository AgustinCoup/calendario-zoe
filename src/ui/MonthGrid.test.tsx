import { render, screen } from '@testing-library/react'
import type { Item } from '../domain/types'
import { PARCHMENT } from './heatColors'
import { MonthGrid } from './MonthGrid'

const NOV = { year: 2026, monthIndex: 10 }

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: '2026-11-10',
  folderId: 'general',
  done: false,
  createdAt: n,
  ...over,
})

const renderGrid = (items: Item[] = [], today = '2026-11-24') =>
  render(<MonthGrid month={NOV} items={items} today={today} onOpenDay={() => {}} onOpenTask={() => {}} />)

/** A clock far enough before the November dates that no date is close. */
const FAR_BEFORE = '2026-01-01'

const cell = (key: string) => document.querySelector(`[data-date="${key}"]`) as HTMLElement

describe('MonthGrid', () => {
  it('renders 42 cells from 2026-10-26 to 2026-12-06 and dims other months', () => {
    renderGrid()
    const cells = screen.getAllByRole('gridcell')
    expect(cells).toHaveLength(42)
    expect(cells[0]).toHaveAttribute('data-date', '2026-10-26')
    expect(cells[41]).toHaveAttribute('data-date', '2026-12-06')
    expect(cell('2026-10-26')).toHaveClass('off')
    expect(cell('2026-12-06')).toHaveClass('off')
    expect(cell('2026-11-01')).not.toHaveClass('off')
  })

  it('labels today with "hoy"', () => {
    renderGrid()
    expect(cell('2026-11-24')).toHaveClass('today')
    expect(cell('2026-11-24')).toHaveTextContent('hoy')
    expect(cell('2026-11-23')).not.toHaveTextContent('hoy')
  })

  it('gives a day more body with more pending tasks and no longer sets --heat', () => {
    renderGrid([
      makeItem(1, { date: '2026-11-10' }),
      makeItem(2, { date: '2026-11-12' }),
      makeItem(3, { date: '2026-11-12' }),
      makeItem(4, { date: '2026-11-12' }),
      makeItem(5, { date: '2026-11-12' }),
    ], FAR_BEFORE)
    const mild = cell('2026-11-10')
    const full = cell('2026-11-12')
    expect(mild.style.getPropertyValue('--bgc')).not.toBe(full.style.getPropertyValue('--bgc'))
    expect(mild.style.getPropertyValue('--heat')).toBe('')
  })

  it('keeps parchment for finished items', () => {
    renderGrid([makeItem(1, { done: true }), makeItem(2, { done: true })])
    expect(cell('2026-11-10').style.getPropertyValue('--bgc')).toBe(PARCHMENT)
  })

  it('hides cells covered by a spanning cell', () => {
    renderGrid([makeItem(1, { note: 'x'.repeat(100) })])
    expect(cell('2026-11-10').style.gridColumn).toContain('span 3')
    expect(cell('2026-11-11').style.display).toBe('none')
  })

  it('sharpens a day as its date gets closer, with the same load', () => {
    renderGrid([
      makeItem(1, { date: '2026-12-04' }), // 10 days
      makeItem(2, { date: '2026-11-30' }), // 6 days
      makeItem(3, { date: '2026-11-25' }), // tomorrow
      makeItem(4, { date: '2026-11-24' }), // today
    ])
    const bg = (k: string) => cell(k).style.getPropertyValue('--bgc')
    expect(new Set(['2026-12-04', '2026-11-30', '2026-11-25', '2026-11-24'].map(bg)).size).toBe(4)
  })

  it('does not sharpen a far date or a day whose tasks are all finished', () => {
    renderGrid([makeItem(1, { date: '2026-11-24', done: true })])
    expect(cell('2026-11-24').style.getPropertyValue('--bgc')).toBe('#e2d4ad')
    expect(cell('2026-11-24')).toHaveAttribute('aria-label', expect.not.stringContaining('vence'))
  })
})

describe('MonthGrid when the month changes under it', () => {
  const DEC = { year: 2026, monthIndex: 11 }
  const FEB = { year: 2027, monthIndex: 1 }
  const JAN = { year: 2027, monthIndex: 0 }
  const props = { items: [], today: '2026-11-24', onOpenDay: () => {}, onOpenTask: () => {} }

  it('keeps focus on the same day number of the new month', () => {
    const { rerender } = render(<MonthGrid month={NOV} {...props} />)
    cell('2026-11-17').focus()
    rerender(<MonthGrid month={DEC} {...props} />)
    expect(document.activeElement).toBe(cell('2026-12-17'))
  })

  it('clamps the day number to the length of the new month', () => {
    const { rerender } = render(<MonthGrid month={JAN} {...props} />)
    cell('2027-01-31').focus()
    rerender(<MonthGrid month={FEB} {...props} />)
    expect(document.activeElement).toBe(cell('2027-02-28'))
  })

  it('does not steal focus when the grid was not focused', () => {
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    const { rerender } = render(<MonthGrid month={NOV} {...props} />)
    outside.focus()
    rerender(<MonthGrid month={DEC} {...props} />)
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })
})
