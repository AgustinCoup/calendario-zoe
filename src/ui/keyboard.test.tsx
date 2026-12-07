import { act, render, screen, within } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { shiftMonth } from '../domain/dates'
import type { Item } from '../domain/types'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { MonthGrid } from './MonthGrid'
import { applyMotionPref } from '../prefs/motion'

// Layers leave at once here; their exit has its own tests (App.layers.test.tsx).
beforeEach(() => applyMotionPref('off'))
afterEach(() => delete document.documentElement.dataset.motion)

const NOV = { year: 2026, monthIndex: 10 }
const TODAY = '2026-11-24'

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: '2026-11-10',
  folderId: 'general',
  done: false,
  createdAt: n,
  ...over,
})

const cell = (key: string) => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${key}"]`)!

interface HarnessProps {
  items?: Item[]
  today?: string
  onOpenDay?: (key: string, opener: HTMLElement) => void
  initialMonth?: { year: number; monthIndex: number }
}

/** A grid with its own month state, as App provides it. */
function Harness({ items = [], today = TODAY, onOpenDay = () => {}, initialMonth = NOV }: HarnessProps) {
  const [month, setMonth] = useState(initialMonth)
  return (
    <MonthGrid
      month={month}
      items={items}
      today={today}
      onOpenDay={onOpenDay}
      onOpenTask={() => {}}
      onShiftMonth={(delta) => setMonth((m) => shiftMonth(m, delta))}
    />
  )
}

const tabStops = () => screen.getAllByRole('gridcell').filter((c) => c.getAttribute('tabindex') === '0')
const gridLabel = () => screen.getByRole('grid').getAttribute('aria-label')

describe('roving tabindex', () => {
  it('gives exactly one cell tabindex=0: today by default', () => {
    render(<Harness />)
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toHaveAttribute('data-date', TODAY)
  })

  it('falls back to the first day of the month when today is not shown', () => {
    render(<Harness today="2030-01-01" />)
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toHaveAttribute('data-date', '2026-11-01')
  })

  it('moves the tab stop with the focus', async () => {
    render(<Harness />)
    cell(TODAY).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toHaveAttribute('data-date', '2026-11-25')
  })

  it('tabbing into the grid lands on the single tab stop', async () => {
    render(<Harness />)
    await userEvent.tab()
    expect(cell(TODAY)).toHaveFocus()
  })
})

describe('arrow navigation', () => {
  it.each([
    ['{ArrowRight}', '2026-11-25'],
    ['{ArrowLeft}', '2026-11-23'],
    ['{ArrowDown}', '2026-12-01'],
    ['{ArrowUp}', '2026-11-17'],
    ['{Home}', '2026-11-23'],
    ['{End}', '2026-11-29'],
  ])('%s from the 24th focuses %s', async (key, expected) => {
    render(<Harness />)
    cell(TODAY).focus()
    await userEvent.keyboard(key)
    expect(cell(expected)).toHaveFocus()
  })

  it('moves into adjacent-month days without changing the month', async () => {
    render(<Harness />)
    cell('2026-11-30').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(cell('2026-12-01')).toHaveFocus()
    expect(gridLabel()).toBe('noviembre de 2026')
    cell('2026-11-02').focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(cell('2026-10-26')).toHaveFocus()
  })

  it('stays put at the edges of the 6x7 grid', async () => {
    render(<Harness />)
    cell('2026-10-26').focus()
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}')
    expect(cell('2026-10-26')).toHaveFocus()
    cell('2026-12-06').focus()
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(cell('2026-12-06')).toHaveFocus()
  })

  it('skips cells hidden under a spanning cell', async () => {
    render(<Harness items={[makeItem(1, { note: 'x'.repeat(100) })]} />)
    expect(cell('2026-11-11').style.display).toBe('none')
    cell('2026-11-10').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(cell('2026-11-13')).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(cell('2026-11-10')).toHaveFocus()
  })
})

describe('PageUp / PageDown', () => {
  it('changes month keeping the day of the month', async () => {
    render(<Harness />)
    cell('2026-11-24').focus()
    await userEvent.keyboard('{PageDown}')
    expect(gridLabel()).toBe('diciembre de 2026')
    expect(cell('2026-12-24')).toHaveFocus()
    expect(tabStops()).toHaveLength(1)
    await userEvent.keyboard('{PageUp}{PageUp}')
    expect(gridLabel()).toBe('octubre de 2026')
    expect(cell('2026-10-24')).toHaveFocus()
  })

  it('uses the same day number in the DISPLAYED month, even from another month cell', async () => {
    render(<Harness />)
    cell('2026-10-26').focus()
    await userEvent.keyboard('{PageDown}')
    expect(gridLabel()).toBe('diciembre de 2026')
    expect(document.activeElement).toBe(cell('2026-12-26'))
    expect(document.activeElement?.getAttribute('role')).toBe('gridcell')
  })

  it('PageUp from a next-month cell goes to the day number in the previous displayed month', async () => {
    render(<Harness />)
    cell('2026-12-02').focus()
    await userEvent.keyboard('{PageUp}')
    expect(gridLabel()).toBe('octubre de 2026')
    expect(cell('2026-10-02')).toHaveFocus()
  })

  it('clamps the day to the length of the new month', async () => {
    render(<Harness initialMonth={{ year: 2026, monthIndex: 9 }} />)
    cell('2026-10-31').focus()
    await userEvent.keyboard('{PageDown}')
    expect(gridLabel()).toBe('noviembre de 2026')
    expect(cell('2026-11-30')).toHaveFocus()
  })

  it('crosses year boundaries in both directions', async () => {
    render(<Harness initialMonth={{ year: 2027, monthIndex: 0 }} today="2027-01-15" />)
    cell('2027-01-15').focus()
    await userEvent.keyboard('{PageUp}')
    expect(gridLabel()).toBe('diciembre de 2026')
    expect(cell('2026-12-15')).toHaveFocus()
    await userEvent.keyboard('{PageDown}')
    expect(gridLabel()).toBe('enero de 2027')
    expect(cell('2027-01-15')).toHaveFocus()
  })

  it('resets the tab stop to today or the 1st when the month changes while the grid is not focused', () => {
    const { rerender } = render(<MonthGrid month={NOV} items={[]} today={TODAY} onOpenDay={() => {}} onOpenTask={() => {}} />)
    act(() => cell('2026-11-03').focus())
    expect(tabStops()[0]).toHaveAttribute('data-date', '2026-11-03')
    act(() => cell('2026-11-03').blur())
    rerender(<MonthGrid month={{ year: 2026, monthIndex: 11 }} items={[]} today={TODAY} onOpenDay={() => {}} onOpenTask={() => {}} />)
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toHaveAttribute('data-date', '2026-12-01')
  })

  it('keeps the week rows mounted across a month change', async () => {
    render(<Harness />)
    const rows = screen.getAllByRole('row')
    cell('2026-11-24').focus()
    await userEvent.keyboard('{PageDown}')
    screen.getAllByRole('row').forEach((row, i) => expect(row).toBe(rows[i]))
  })
})

describe('opening a day', () => {
  it.each(['{Enter}', ' '])('%j on a focused cell opens it with the cell as opener', async (key) => {
    const onOpenDay = vi.fn()
    render(<Harness onOpenDay={onOpenDay} />)
    cell(TODAY).focus()
    await userEvent.keyboard(key)
    expect(onOpenDay).toHaveBeenCalledTimes(1)
    expect(onOpenDay).toHaveBeenCalledWith(TODAY, cell(TODAY))
  })

  it('ignores keys whose target is not the cell itself', async () => {
    const onOpenDay = vi.fn()
    render(<Harness items={[makeItem(1, { date: TODAY }), makeItem(2, { date: TODAY })]} onOpenDay={onOpenDay} />)
    const block = within(cell(TODAY)).getAllByTestId('task-block')[0]
    block.focus()
    await userEvent.keyboard('{ArrowRight}{ArrowDown}{Home}{PageDown}')
    expect(block).toHaveFocus()
    expect(gridLabel()).toBe('noviembre de 2026')
    expect(onOpenDay).not.toHaveBeenCalled()
  })
})

describe('ARIA', () => {
  it('has every row as a direct child of the grid, with the weekday headers in the first', () => {
    render(<Harness />)
    const grid = screen.getByRole('grid', { name: 'noviembre de 2026' })
    expect(grid).toHaveAttribute('aria-colcount', '7')
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(7) // header row + six weeks
    rows.forEach((row) => expect(row.parentElement).toBe(grid))
    expect(within(rows[0]).getAllByRole('columnheader')).toHaveLength(7)
    expect(screen.getAllByRole('columnheader')).toHaveLength(7)
    expect(within(rows[1]).getAllByRole('gridcell')).toHaveLength(7)
    expect(rows[1].style.display).toBe('contents')
  })

  it('declares the column span of spanning cells', () => {
    render(<Harness items={[makeItem(1, { note: 'x'.repeat(100) })]} />)
    expect(cell('2026-11-10')).toHaveAttribute('aria-colspan', '3')
    expect(cell('2026-11-12')).not.toHaveAttribute('aria-colspan')
  })

  it('labels each cell with its full date and task count', () => {
    render(
      <Harness
        items={[makeItem(1, { date: TODAY }), makeItem(2, { date: TODAY }), makeItem(3, { date: TODAY }), makeItem(4)]}
      />,
    )
    expect(cell(TODAY)).toHaveAttribute('aria-label', 'martes 24 de noviembre de 2026, 3 tareas pendientes, vence hoy')
    expect(cell('2026-11-10')).toHaveAttribute('aria-label', 'martes 10 de noviembre de 2026, 1 tarea pendiente, vencida')
    expect(cell('2026-11-11')).toHaveAttribute('aria-label', 'miércoles 11 de noviembre de 2026, sin tareas')
  })

  it('marks only today with aria-current="date"', () => {
    render(<Harness />)
    expect(document.querySelectorAll('[aria-current="date"]')).toHaveLength(1)
    expect(cell(TODAY)).toHaveAttribute('aria-current', 'date')
  })
})

describe('Esc layering in the app', () => {
  const todayKey = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const dayPanel = () => document.querySelector<HTMLElement>('.day-panel')

  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(
      DEFAULT_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        folders: [GENERAL_FOLDER],
        items: [{ id: 'x', title: 'Tarea', date: todayKey(), folderId: 'general', done: false, createdAt: 1 }],
      }),
    )
  })

  it('Enter expands the focused day and Esc returns focus to that cell', async () => {
    render(<App />)
    cell(todayKey()).focus()
    await userEvent.keyboard('{ArrowRight}{ArrowLeft}{Enter}')
    expect(dayPanel()).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(dayPanel()).toBeNull()
    expect(cell(todayKey())).toHaveFocus()
  })

  it('closes form, then popover, then day panel, one layer per Esc', async () => {
    render(<App />)
    cell(todayKey()).focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
    expect(screen.getByRole('dialog', { name: 'Editar tarea' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Editar tarea' })).toBeNull()
    expect(dayPanel()).not.toBeNull()
    await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
    expect(document.querySelector('.popover')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(document.querySelector('.popover')).toBeNull()
    expect(dayPanel()).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(dayPanel()).toBeNull()
  })

  it('N creates for the expanded day', async () => {
    render(<App />)
    cell(todayKey()).focus()
    await userEvent.keyboard('{Enter}n')
    expect(within(screen.getByRole('dialog', { name: 'Nueva tarea' })).getByLabelText('Fecha')).toHaveValue(todayKey())
  })

  it('PageDown moves the whole app to the next month and keeps one tab stop', async () => {
    render(<App />)
    const before = gridLabel()
    cell(todayKey()).focus()
    await userEvent.keyboard('{PageDown}')
    expect(gridLabel()).not.toBe(before)
    expect(document.activeElement?.getAttribute('role')).toBe('gridcell')
    expect(tabStops()).toHaveLength(1)
  })
})
