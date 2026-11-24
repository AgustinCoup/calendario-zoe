import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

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
      version: 1,
      items: [{ id: 'x', title: 'Tarea de prueba', date: today(), priority: 'low', done: false, createdAt: 1 }],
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
