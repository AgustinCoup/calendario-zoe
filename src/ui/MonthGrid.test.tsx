import { render, screen } from '@testing-library/react'
import type { Item } from '../domain/types'
import { MonthGrid } from './MonthGrid'

const NOV = { year: 2026, monthIndex: 10 }

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: '2026-11-10',
  priority: 'medium',
  done: false,
  createdAt: n,
  ...over,
})

const renderGrid = (items: Item[] = []) =>
  render(<MonthGrid month={NOV} items={items} today="2026-11-24" onOpenDay={() => {}} onOpenTask={() => {}} />)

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
      makeItem(1, { priority: 'high', date: '2026-11-10' }),
      makeItem(2, { priority: 'high', date: '2026-11-12' }),
      makeItem(3, { date: '2026-11-12' }),
    ])
    const mild = cell('2026-11-10')
    const hot = cell('2026-11-12')
    const mildHeat = Number(mild.style.getPropertyValue('--heat'))
    const hotHeat = Number(hot.style.getPropertyValue('--heat'))
    expect(mildHeat).toBeCloseTo(0.41, 2)
    expect(hotHeat).toBeCloseTo(0.71, 2)
    expect(mild.style.color).not.toBe(hot.style.color)
    expect(mild.style.getPropertyValue('--bgc')).not.toBe(hot.style.getPropertyValue('--bgc'))
  })

  it('does not raise the heat with finished items', () => {
    renderGrid([makeItem(1, { done: true }), makeItem(2, { done: true, priority: 'high' })])
    const c = cell('2026-11-10')
    expect(Number(c.style.getPropertyValue('--heat'))).toBe(0)
    expect(c.style.getPropertyValue('--bgc')).toBe('#e2d4ad')
  })

  it('hides cells covered by a spanning cell', () => {
    renderGrid([makeItem(1, { note: 'x'.repeat(100) })])
    expect(cell('2026-11-10').style.gridColumn).toContain('span 3')
    expect(cell('2026-11-11').style.display).toBe('none')
  })
})
