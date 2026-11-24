import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { todayKey } from '../domain/dates'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const stored = () => JSON.parse(localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '{"items":[]}').items
const dialog = () => screen.getByRole('dialog')

beforeEach(() => localStorage.clear())

test('the N key opens the form with today as default date', async () => {
  render(<App />)
  await userEvent.keyboard('n')
  expect(dialog()).toHaveAccessibleName('Nueva tarea')
  expect(within(dialog()).getByLabelText('Fecha')).toHaveValue(todayKey())
})

test('typing n inside the form does not open another one; Esc closes it', async () => {
  render(<App />)
  await userEvent.keyboard('n')
  await userEvent.keyboard('nn')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(within(dialog()).getByLabelText('Título')).toHaveValue('nn')
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('N with modifier keys does not open the form', async () => {
  render(<App />)
  await userEvent.keyboard('{Control>}n{/Control}')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('the top bar + opens the form and creating saves a task', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
  await userEvent.type(within(dialog()).getByLabelText('Título'), 'Comprar pan')
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(stored()).toMatchObject([{ title: 'Comprar pan', date: todayKey(), priority: 'medium', done: false }])
})

test('the tray + creates an undated task', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea en la bandeja' }))
  expect(within(dialog()).getByLabelText('Fecha')).toHaveValue('')
  await userEvent.type(within(dialog()).getByLabelText('Título'), 'Algún día')
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(stored()[0]).toMatchObject({ title: 'Algún día', date: null })
})

test('editing from the popover prefills and dispatches an update', async () => {
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({ version: 1, items: [{ id: 'x', title: 'Original', date: todayKey(), priority: 'low', done: false, createdAt: 1 }] }),
  )
  render(<App />)
  await userEvent.click(await screen.findByTestId('task-block'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(dialog()).toHaveAccessibleName('Editar tarea')
  const title = within(dialog()).getByLabelText('Título')
  expect(title).toHaveValue('Original')
  await userEvent.clear(title)
  await userEvent.type(title, 'Cambiada')
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Alta' }))
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(stored()).toHaveLength(1)
  expect(stored()[0]).toMatchObject({ id: 'x', title: 'Cambiada', priority: 'high', createdAt: 1 })
})
