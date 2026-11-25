import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { todayKey } from '../domain/dates'
import { GENERAL_FOLDER } from '../domain/folders'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const TODAY = todayKey()
const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const heading = () => document.querySelector('h1')!.textContent
const grid = () => screen.getByRole('grid')
const todayCell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${TODAY}"]`)!
const wheelDown = (target: Element = grid()) => fireEvent.wheel(target, { deltaY: 100 })

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER, work],
      items: [{ id: 'x', title: 'Tarea de prueba', date: TODAY, folderId: 'general', done: false, createdAt: 1 }],
    }),
  )
})

describe('stepped month scrolling', () => {
  it('a wheel gesture over the grid advances one month, downward = the future', () => {
    render(<App />)
    const before = new Date(`${TODAY}T12:00:00`)
    wheelDown()
    const next = new Date(before.getFullYear(), before.getMonth() + 1, 1)
    expect(screen.getByRole('status', { name: 'Mes mostrado' }).textContent).toMatch(new RegExp(`${next.getFullYear()}$`))
    expect(heading()).toContain(String(next.getFullYear()))
  })

  it('goes one month back for an upward wheel', () => {
    render(<App />)
    const before = heading()
    fireEvent.wheel(grid(), { deltaY: -100 })
    expect(heading()).not.toBe(before)
    expect(screen.getByRole('status', { name: 'Mes mostrado' }).textContent).toMatch(/ de \d{4}$/)
  })

  it('keeps focus on the same day number after a wheel step', () => {
    render(<App />)
    const middle = document.querySelector<HTMLElement>(`[role="gridcell"]:not(.off)[data-date$="-15"]`)!
    middle.focus()
    wheelDown()
    expect(document.activeElement).toHaveAttribute('role', 'gridcell')
    expect(document.activeElement?.getAttribute('data-date')).toMatch(/-15$/)
    expect(document.activeElement).not.toBe(middle)
  })

  it('does not step while a day is expanded', async () => {
    render(<App />)
    await userEvent.click(todayCell())
    const before = heading()
    const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    document.querySelector('.month-pager')!.dispatchEvent(e)
    expect(heading()).toBe(before)
    expect(e.defaultPrevented).toBe(false)
  })

  it('does not step while a task popover is open', async () => {
    render(<App />)
    await userEvent.click(await screen.findByTestId('task-block'))
    const before = heading()
    wheelDown()
    expect(heading()).toBe(before)
  })

  it('does not step while the item form is open', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
    const before = heading()
    wheelDown()
    expect(heading()).toBe(before)
  })

  it('does not step in annotate mode', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    const before = heading()
    wheelDown()
    expect(heading()).toBe(before)
  })

  it('does not step while a folder dialog is open', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Nueva carpeta' }))
    const before = heading()
    wheelDown()
    expect(heading()).toBe(before)
  })

  it('a wheel over the folder strip does not step the month', () => {
    render(<App />)
    const before = heading()
    fireEvent.wheel(screen.getByRole('group', { name: 'Pestañas de carpetas' }), { deltaY: 100 })
    expect(heading()).toBe(before)
  })

  it('PageDown still changes the month from the grid', async () => {
    render(<App />)
    const before = heading()
    todayCell().focus()
    await userEvent.keyboard('{PageDown}')
    expect(heading()).not.toBe(before)
  })
})
