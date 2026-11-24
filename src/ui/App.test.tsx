import { render, screen } from '@testing-library/react'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

test('renders the month title and the tray strip', () => {
  render(<App />)
  expect(screen.getByText('Pendientes')).toBeInTheDocument()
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
    JSON.stringify({ version: 1, items: [{ id: 'x', title: 'Tarea de prueba', date: key(new Date()), priority: 'low', done: false, createdAt: 1 }] }),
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
    JSON.stringify({ version: 1, items: [{ id: 'x', title: 'Tarea de prueba', date, priority: 'low', done: false, createdAt: 1 }] }),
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
  expect(screen.getByRole('grid')).toHaveFocus()
})
