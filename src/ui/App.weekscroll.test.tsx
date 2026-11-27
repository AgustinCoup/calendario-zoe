import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GENERAL_FOLDER } from '../domain/folders'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

// Tuesday 2026-12-01: the first row starts on Monday 2026-11-30, so the label and the month differ.
const TODAY = '2026-12-01'
const heading = () => document.querySelector('h1')!.textContent
const firstDay = () => screen.getAllByRole('gridcell')[0].dataset.date
const cellOf = (key: string) => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${key}"]`)!
const wheel = (deltaY: number, target: Element = screen.getByRole('grid')) => fireEvent.wheel(target, { deltaY })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00`) })
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Tarea de prueba', date: TODAY, folderId: 'general', done: false, createdAt: 1, start: '09:00' }],
    }),
  )
})
afterEach(() => vi.useRealTimers())

async function openWeeks(name: '1 sem' | '2 sem' | '3 sem' = '2 sem') {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name }))
}

describe('week stepping', () => {
  it('names the month of the first row (the Monday is still in November)', async () => {
    await openWeeks()
    expect(firstDay()).toBe('2026-11-30')
    expect(heading()).toContain('Noviembre')
  })

  it.each(['1 sem', '2 sem', '3 sem'] as const)('one wheel gesture advances exactly one week in %s', async (name) => {
    await openWeeks(name)
    const cells = screen.getAllByRole('gridcell').length
    wheel(100)
    expect(firstDay()).toBe('2026-12-07')
    expect(screen.getAllByRole('gridcell')).toHaveLength(cells)
    expect(heading()).toContain('Diciembre')
  })

  it('goes back a week on an upward wheel', async () => {
    await openWeeks()
    wheel(-100)
    expect(firstDay()).toBe('2026-11-23')
    expect(heading()).toContain('Noviembre')
  })

  it('PageDown and PageUp from a focused day step a week and keep the same weekday and row', async () => {
    await openWeeks()
    cellOf('2026-12-02').focus()
    await userEvent.keyboard('{PageDown}')
    expect(firstDay()).toBe('2026-12-07')
    expect(document.activeElement).toBe(cellOf('2026-12-09'))
    await userEvent.keyboard('{PageUp}')
    expect(firstDay()).toBe('2026-11-30')
    expect(document.activeElement).toBe(cellOf('2026-12-02'))
  })

  it('the top-bar arrows step weeks and are named for weeks', async () => {
    await openWeeks()
    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    expect(firstDay()).toBe('2026-12-07')
    await userEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(firstDay()).toBe('2026-11-30')
    expect(screen.queryByRole('button', { name: /^Mes (anterior|siguiente)$/ })).not.toBeInTheDocument()
  })

  it('Weeks -> Month returns to the month of the first visible week', async () => {
    await openWeeks('1 sem')
    wheel(100)
    wheel(-100)
    wheel(100)
    expect(firstDay()).toBe('2026-12-07')
    await userEvent.click(screen.getByRole('button', { name: 'Mes' }))
    expect(heading()).toContain('Diciembre')
  })

  it('arrows stay at the edge of the visible weeks (like the month grid): they never step', async () => {
    await openWeeks()
    cellOf('2026-12-13').focus()
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(firstDay()).toBe('2026-11-30')
    expect(document.activeElement).toBe(cellOf('2026-12-13'))
  })

  it('does not step while a day is expanded', async () => {
    await openWeeks()
    await userEvent.click(cellOf(TODAY))
    const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    document.querySelector('.weeks-wrap')!.dispatchEvent(e)
    expect(firstDay()).toBe('2026-11-30')
    expect(e.defaultPrevented).toBe(false)
  })

  it('does not step while a task popover, the item form or a folder dialog is open', async () => {
    await openWeeks()
    await userEvent.click(screen.getByText('Tarea de prueba'))
    wheel(100)
    expect(firstDay()).toBe('2026-11-30')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
    wheel(100)
    expect(firstDay()).toBe('2026-11-30')
    await userEvent.click(screen.getByRole('button', { name: /Cancelar/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Nueva carpeta' }))
    wheel(100)
    expect(firstDay()).toBe('2026-11-30')
  })

  it('ignores a wheel over the folder strip', async () => {
    await openWeeks()
    wheel(100, screen.getByRole('group', { name: 'Pestañas de carpetas' }))
    expect(firstDay()).toBe('2026-11-30')
  })

  it('moves focus to the new grid when a view hotkey is pressed from a focused cell', async () => {
    render(<App />)
    cellOf(TODAY).focus()
    await userEvent.keyboard('2')
    expect(document.activeElement).toHaveAttribute('role', 'gridcell')
    await userEvent.keyboard('1')
    expect(document.activeElement).toHaveAttribute('role', 'gridcell')
    expect(document.activeElement).toHaveAttribute('tabindex', '0')
  })
})
