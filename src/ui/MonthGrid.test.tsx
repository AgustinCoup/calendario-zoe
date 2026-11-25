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

  it('sets --heat between 0 and 1 and switches to cream text only on the hotter cell', () => {
    renderGrid([
      makeItem(1, { date: '2026-11-10' }),
      makeItem(2, { date: '2026-11-12' }),
      makeItem(3, { date: '2026-11-12' }),
      makeItem(4, { date: '2026-11-12' }),
      makeItem(5, { date: '2026-11-12' }),
    ], FAR_BEFORE)
    const mild = cell('2026-11-10')
    const hot = cell('2026-11-12')
    const mildHeat = Number(mild.style.getPropertyValue('--heat'))
    const hotHeat = Number(hot.style.getPropertyValue('--heat'))
    expect(mildHeat).toBeCloseTo(1 / 3.4, 2)
    expect(hotHeat).toBe(1)
    expect(mild.style.color).not.toBe(hot.style.color)
    expect(mild.style.getPropertyValue('--bgc')).not.toBe(hot.style.getPropertyValue('--bgc'))
  })

  it('does not raise the heat with finished items', () => {
    renderGrid([makeItem(1, { done: true }), makeItem(2, { done: true })])
    const c = cell('2026-11-10')
    expect(Number(c.style.getPropertyValue('--heat'))).toBe(0)
    expect(c.style.getPropertyValue('--bgc')).toBe('#e2d4ad')
  })

  it('hides cells covered by a spanning cell', () => {
    renderGrid([makeItem(1, { note: 'x'.repeat(100) })])
    expect(cell('2026-11-10').style.gridColumn).toContain('span 3')
    expect(cell('2026-11-11').style.display).toBe('none')
  })

  it('reddens a day more the closer its date is, with the same load', () => {
    renderGrid(
      [
        makeItem(1, { date: '2026-12-04' }), // 10 days
        makeItem(2, { date: '2026-11-30' }), // 6 days
        makeItem(3, { date: '2026-11-25' }), // tomorrow
        makeItem(4, { date: '2026-11-24' }), // today
      ],
    )
    const bg = (k: string) => cell(k).style.getPropertyValue('--bgc')
    expect(new Set(['2026-12-04', '2026-11-30', '2026-11-25', '2026-11-24'].map(bg)).size).toBe(4)
    // Distance from plain parchment grows along the parchment -> red -> deep red path.
    const away = (k: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg(k).slice(i, i + 2), 16) - parseInt(PARCHMENT.slice(i, i + 2), 16))
      return Math.hypot(r, g, b)
    }
    expect(away('2026-12-04')).toBeLessThan(away('2026-11-30'))
    expect(away('2026-11-30')).toBeLessThan(away('2026-11-25'))
    expect(away('2026-11-25')).toBeLessThan(away('2026-11-24'))
  })

  it('does not redden a far date or a day whose tasks are all finished', () => {
    renderGrid([makeItem(1, { date: '2026-11-24', done: true })])
    expect(cell('2026-11-24').style.getPropertyValue('--bgc')).toBe('#e2d4ad')
    expect(cell('2026-11-24')).toHaveAttribute('aria-label', expect.not.stringContaining('vence'))
  })
})
