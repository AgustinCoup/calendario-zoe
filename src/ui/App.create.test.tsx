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
  expect(stored()).toMatchObject([{ title: 'Comprar pan', date: todayKey(), folderId: 'general', done: false }])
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
    JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [{ id: 'x', title: 'Original', date: todayKey(), folderId: 'general', done: false, createdAt: 1 }] }),
  )
  render(<App />)
  await userEvent.click(await screen.findByTestId('task-block'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(dialog()).toHaveAccessibleName('Editar tarea')
  const title = within(dialog()).getByLabelText('Título')
  expect(title).toHaveValue('Original')
  await userEvent.clear(title)
  await userEvent.type(title, 'Cambiada')
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(stored()).toHaveLength(1)
  expect(stored()[0]).toMatchObject({ id: 'x', title: 'Cambiada', folderId: 'general', createdAt: 1 })
})

const HOSTILE_TITLE = '<img src=x onerror=alert(1)> 🔥'
const HOSTILE_NOTE = '<b>negrita</b><script>alert(1)</script>'

test('hostile title and note appear as literal text in the block and the popover', async () => {
  const { fireEvent } = await import('@testing-library/react')
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
  fireEvent.change(within(dialog()).getByLabelText('Título'), { target: { value: HOSTILE_TITLE } })
  fireEvent.change(within(dialog()).getByLabelText('Nota'), { target: { value: HOSTILE_NOTE } })
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))

  const block = await screen.findByTestId('task-block')
  expect(block).toHaveTextContent(HOSTILE_TITLE)
  expect(block).toHaveTextContent(HOSTILE_NOTE)
  await userEvent.click(block)
  expect(dialog()).toHaveAccessibleName(HOSTILE_TITLE)
  expect(dialog().querySelector('.pop-title')?.textContent).toBe(HOSTILE_TITLE)
  expect(dialog().querySelector('.pop-note')?.textContent).toBe(HOSTILE_NOTE)
  for (const el of Array.from(document.querySelectorAll('[aria-label], [title]'))) {
    expect(el.getAttribute('aria-label') ?? el.getAttribute('title')).not.toMatch(/<script/)
  }
  expect(document.querySelector('img')).toBeNull()
  expect(Array.from(document.querySelectorAll('b')).some((b) => b.textContent === 'negrita')).toBe(false)
  expect(document.querySelector('script')).toBeNull()
})

function seed(over: object = {}) {
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Original', note: 'nota', start: '10:00', date: todayKey(), folderId: 'general', done: false, createdAt: 1, ...over }],
    }),
  )
}

async function openEdit() {
  render(<App />)
  await userEvent.click(await screen.findByTestId('task-block'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
}

test('clearing note and time while editing removes both keys', async () => {
  const { fireEvent } = await import('@testing-library/react')
  seed()
  await openEdit()
  await userEvent.clear(within(dialog()).getByLabelText('Nota'))
  fireEvent.change(within(dialog()).getByLabelText('Hora de inicio'), { target: { value: '' } })
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  const item = stored()[0]
  expect(item).not.toHaveProperty('note')
  expect(item).not.toHaveProperty('start')
})

test('clearing the date while editing stores date null', async () => {
  const { fireEvent } = await import('@testing-library/react')
  seed()
  await openEdit()
  fireEvent.change(within(dialog()).getByLabelText('Fecha'), { target: { value: '' } })
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(stored()[0]).toMatchObject({ id: 'x', date: null })
})

test('+ and N while editing keep the edit: the next save is an update, not an add', async () => {
  seed()
  await openEdit()
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
  expect(dialog()).toHaveAccessibleName('Editar tarea')
  expect(within(dialog()).getByLabelText('Título')).toHaveValue('Original')
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(stored()).toHaveLength(1)
})

test('an invalid date is rejected and never reaches storage', async () => {
  const { fireEvent } = await import('@testing-library/react')
  render(<App />)
  await userEvent.keyboard('n')
  await userEvent.type(within(dialog()).getByLabelText('Título'), 'Fecha rara')
  fireEvent.change(within(dialog()).getByLabelText('Fecha'), { target: { value: '0024-11-24' } })
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(dialog()).toBeInTheDocument()
  expect(stored()).toHaveLength(0)
})

test('after saving an edit focus returns to the edited task', async () => {
  seed()
  await openEdit()
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(screen.getByTestId('task-block')).toHaveFocus()
})

test('after saving an edit that moves the task out of view focus lands on the grid', async () => {
  const { fireEvent } = await import('@testing-library/react')
  seed()
  await openEdit()
  // Another month: the task leaves the visible grid without becoming undated.
  fireEvent.change(within(dialog()).getByLabelText('Fecha'), { target: { value: '2000-01-15' } })
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  // The grid's single tab stop, not a dead-end container.
  expect(document.activeElement).toBe(document.querySelector('[role="gridcell"][tabindex="0"]'))
})

test('cancelling an edit with Esc or Cancelar focuses the task block', async () => {
  seed()
  await openEdit()
  await userEvent.keyboard('{Escape}')
  expect(screen.getByTestId('task-block')).toHaveFocus()
  await userEvent.click(screen.getByTestId('task-block'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancelar' }))
  expect(screen.getByTestId('task-block')).toHaveFocus()
})

test('editing an undated tray chip returns focus to that chip', async () => {
  seed({ date: null })
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: /^Sin fecha/ }))
  await userEvent.click(await screen.findByTestId('tray-chip'))
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  await userEvent.click(within(dialog()).getByRole('button', { name: 'Guardar' }))
  expect(screen.getByTestId('tray-chip')).toHaveFocus()
})
