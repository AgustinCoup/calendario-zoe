import { render, screen, within } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import userEvent from '@testing-library/user-event'
import { todayKey } from '../domain/dates'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { applyMotionPref } from '../prefs/motion'

// Layers leave at once here; their exit has its own tests (App.layers.test.tsx).
beforeEach(() => applyMotionPref('off'))
afterEach(() => delete document.documentElement.dataset.motion)

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const cell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${today()}"]`)!
const dayPanel = () => document.querySelector<HTMLElement>('.day-panel')

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Tarea de prueba', date: today(), folderId: 'general', done: false, createdAt: 1 }],
    }),
  )
})

test('clicking a cell expands that day', async () => {
  render(<App />)
  await userEvent.click(cell())
  expect(dayPanel()).not.toBeNull()
  expect(within(dayPanel()!).getByText('Tarea de prueba')).toBeInTheDocument()
})

test('Esc closes the day and focus returns to the cell', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.keyboard('{Escape}')
  expect(dayPanel()).toBeNull()
  expect(cell()).toHaveFocus()
})

test('the + inside the day opens the form for that day, above the day panel', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(within(dayPanel()!).getByRole('button', { name: 'Nueva tarea' }))
  const form = screen.getByRole('dialog', { name: 'Nueva tarea' })
  expect(within(form).getByLabelText('Fecha')).toHaveValue(today())
  expect(dayPanel()).not.toBeNull()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Nueva tarea' })).toBeNull()
  expect(dayPanel()).not.toBeNull()
})

test('Esc with a popover open closes only the popover', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
  expect(document.querySelector('.popover')).not.toBeNull()
  await userEvent.keyboard('{Escape}')
  expect(document.querySelector('.popover')).toBeNull()
  expect(dayPanel()).not.toBeNull()
  await userEvent.keyboard('{Escape}')
  expect(dayPanel()).toBeNull()
})

test('finishing a task from the expanded day works', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
  await userEvent.click(screen.getByRole('button', { name: 'Dar por cumplida' }))
  expect(within(dayPanel()!).getByTestId('day-item')).toHaveClass('done')
})

test('changing the month closes the day', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
  expect(dayPanel()).toBeNull()
})

test('N opens the form for the expanded day, not for today', async () => {
  render(<App />)
  const other = Array.from(document.querySelectorAll<HTMLElement>('[role="gridcell"]')).find(
    (c) => c.dataset.date !== todayKey() && !c.classList.contains('off'),
  )!
  await userEvent.click(other)
  await userEvent.keyboard('n')
  expect(within(screen.getByRole('dialog', { name: 'Nueva tarea' })).getByLabelText('Fecha')).toHaveValue(other.dataset.date)
})

test('Tab and Shift+Tab cycle inside the day panel', async () => {
  render(<App />)
  await userEvent.click(cell())
  const panel = dayPanel()!
  expect(panel).toHaveAttribute('aria-modal', 'true')
  const buttons = within(panel).getAllByRole('button')
  const last = buttons[buttons.length - 1]
  last.focus()
  await userEvent.tab()
  expect(buttons[0]).toHaveFocus()
  await userEvent.tab({ shift: true })
  expect(last).toHaveFocus()
  panel.focus()
  await userEvent.tab({ shift: true })
  expect(panel.contains(document.activeElement)).toBe(true)
})

test('deleting from the panel keeps focus in the panel and Esc returns it to the cell', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
  await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
  expect(dayPanel()!.contains(document.activeElement)).toBe(true)
  await userEvent.keyboard('{Escape}')
  expect(dayPanel()).toBeNull()
  expect(cell()).toHaveFocus()
})

test('an edit that moves the task away keeps focus in the panel', async () => {
  render(<App />)
  await userEvent.click(cell())
  await userEvent.click(within(dayPanel()!).getByTestId('day-item'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  const form = screen.getByRole('dialog', { name: 'Editar tarea' })
  const other = Array.from(document.querySelectorAll<HTMLElement>('[role="gridcell"]')).find(
    (c) => c.dataset.date !== todayKey() && !c.classList.contains('off'),
  )!.dataset.date!
  const date = within(form).getByLabelText('Fecha') as HTMLInputElement
  await userEvent.clear(date)
  await userEvent.type(date, other)
  await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
  expect(screen.queryByRole('dialog', { name: 'Editar tarea' })).toBeNull()
  expect(dayPanel()!.contains(document.activeElement)).toBe(true)
})

test('the press that dismisses a popover does not also expand a day', async () => {
  render(<App />)
  await userEvent.click(screen.getByTestId('task-block'))
  expect(document.querySelector('.popover')).not.toBeNull()
  const other = Array.from(document.querySelectorAll<HTMLElement>('[role="gridcell"]')).find(
    (c) => c.dataset.date !== todayKey() && !c.classList.contains('off'),
  )!
  await userEvent.click(other)
  expect(document.querySelector('.popover')).toBeNull()
  expect(dayPanel()).toBeNull()
  await userEvent.click(other)
  expect(dayPanel()).not.toBeNull()
})
