import { act, fireEvent, render, screen } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

test('renders the month title and the folder strip', () => {
  render(<App />)
  expect(screen.getByText('Carpetas')).toBeInTheDocument()
  expect(screen.getByRole('grid')).toBeInTheDocument()
})

test('the arrows change the month shown by the app', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  render(<App />)
  const before = screen.getByRole('heading').textContent
  await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
  expect(screen.getByRole('heading').textContent).not.toBe(before)
})

test('clicking a task opens its popover; Esc closes it and focus returns to the task', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [{ id: 'x', title: 'Tarea de prueba', date: key(new Date()), folderId: 'general', done: false, createdAt: 1 }] }),
  )
  render(<App />)
  const block = await screen.findByTestId('task-block')
  await userEvent.click(block)
  expect(screen.getByRole('dialog')).toHaveTextContent('Tarea de prueba')
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(block).toHaveFocus()
})

async function openSeededTask() {
  const { default: userEvent } = await import('@testing-library/user-event')
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [{ id: 'x', title: 'Tarea de prueba', date, folderId: 'general', done: false, createdAt: 1 }] }),
  )
  render(<App />)
  await userEvent.click(await screen.findByTestId('task-block'))
  return userEvent
}

test('changing the month by keyboard closes the popover', async () => {
  const userEvent = await openSeededTask()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  screen.getByRole('button', { name: 'Mes siguiente' }).focus()
  const next = screen.getByRole('button', { name: 'Mes siguiente' })
  await userEvent.keyboard('{Enter}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(next).toHaveFocus()
})

test('deleting the item closes the popover and focus lands on the grid', async () => {
  const userEvent = await openSeededTask()
  await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  // The grid's single tab stop, not a dead-end container.
  expect(document.activeElement).toBe(document.querySelector('[role="gridcell"][tabindex="0"]'))
})

async function seedTray() {
  const { default: userEvent } = await import('@testing-library/user-event')
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [{ id: 'p', title: 'Sin fecha', date: null, folderId: 'general', done: false, createdAt: 1 }] }),
  )
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: /^Sin fecha/ }))
  await userEvent.click(await screen.findByTestId('tray-chip'))
  return userEvent
}

test('a tray chip opens the popover anchored to it, flipped above', async () => {
  const rect = { left: 10, right: 90, top: 700, bottom: 726, width: 80, height: 26, x: 10, y: 700, toJSON: () => ({}) }
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('tray-chip')
      ? (rect as DOMRect)
      : ({ left: 0, right: 320, top: 0, bottom: 200, width: 320, height: 200, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
  })
  Object.defineProperty(window, 'innerHeight', { value: 728, configurable: true })
  try {
    await seedTray()
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Sin fecha')
    expect(parseFloat(dialog.style.top)).toBeLessThan(rect.top)
  } finally {
    spy.mockRestore()
  }
})

test('finishing or deleting from the tray popover updates the tray', async () => {
  const userEvent = await seedTray()
  await userEvent.click(screen.getByRole('button', { name: 'Dar por cumplida' }))
  expect(screen.getByTestId('tray-chip')).toHaveClass('done')
  await userEvent.click(screen.getByTestId('tray-chip'))
  await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
  expect(screen.queryByTestId('tray-chip')).toBeNull()
  expect(screen.getByText('No hay tareas aquí')).toBeInTheDocument()
})

describe('today moves on at midnight', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-11-24T23:59:50'))
  })
  afterEach(() => vi.useRealTimers())

  const todayCell = () => document.querySelector('[role="gridcell"][aria-current="date"]')?.getAttribute('data-date')

  test('the highlighted day and the N shortcut follow the new date without a reload', async () => {
    render(<App />)
    expect(todayCell()).toBe('2026-11-24')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000)
    })
    expect(todayCell()).toBe('2026-11-25')
    expect(document.querySelectorAll('.today-label')).toHaveLength(1)
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'n' })
    })
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-11-25')
  })
})
