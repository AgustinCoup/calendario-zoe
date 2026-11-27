import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { todayKey } from '../domain/dates'
import { FOLDER_COLOR_NAMES, GENERAL_FOLDER } from '../domain/folders'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const TODAY = todayKey()

const task = (id: string, folderId: string, over: Record<string, unknown> = {}) => ({
  id, title: `Tarea ${id}`, date: TODAY, folderId, done: false, createdAt: 1, ...over,
})
const seed = (items: object[], folders: object[] = [GENERAL_FOLDER, work]) =>
  localStorage.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ version: 2, folders, items }))
const stored = () => JSON.parse(localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '{}')
const tab = (id: string) => document.querySelector<HTMLElement>(`[data-folder-tab="${id}"]`)!
const blocks = () => screen.queryAllByTestId('task-block').map((b) => b.textContent)
const todayCell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${TODAY}"]`)!

beforeEach(() => localStorage.clear())

describe('filtering the calendar', () => {
  beforeEach(() => seed([task('a', 'general'), task('b', 'work'), task('c', 'work', { date: null })]))

  it('hides the other folders and recalculates the day', async () => {
    render(<App />)
    expect(blocks()).toHaveLength(2)
    expect(todayCell()).toHaveAccessibleName(/2 tareas pendientes/)
    await userEvent.click(tab('work'))
    expect(blocks()).toEqual([expect.stringContaining('Tarea b')])
    expect(todayCell()).toHaveAccessibleName(/1 tarea pendiente/)
    await userEvent.click(tab('general'))
    expect(blocks()).toEqual([expect.stringContaining('Tarea a')])
  })

  it('a folder without tasks that day leaves the day empty', async () => {
    seed([task('a', 'general')])
    render(<App />)
    await userEvent.click(tab('work'))
    expect(blocks()).toEqual([])
    expect(todayCell()).toHaveAccessibleName(/sin tareas/)
  })

  it('clicking the active tab again shows everything', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.click(tab('work'))
    expect(blocks()).toHaveLength(2)
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
  })

  it('the expanded day shows only the filtered folder', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.click(todayCell())
    const panel = document.querySelector<HTMLElement>('.day-panel')!
    expect(within(panel).getAllByTestId('day-item').map((i) => i.textContent)).toEqual([expect.stringContaining('Tarea b')])
  })

  it('"Sin fecha" respects the filter', async () => {
    seed([task('a', 'general', { date: null }), task('c', 'work', { date: null })])
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.click(tab('undated'))
    expect(screen.getAllByTestId('tray-chip').map((c) => c.textContent)).toEqual(['Tarea c'])
  })

  it('Esc in the strip clears the filter', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.keyboard('{Escape}')
    expect(blocks()).toHaveLength(2)
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
  })

  it('Esc closes the balloon opened from a panel chip and keeps the filter', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.click(screen.getAllByTestId('tray-chip')[0])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tab('work')).toHaveAttribute('aria-pressed', 'true')
  })

  it('a new task defaults to the filtered folder', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.keyboard('n')
    expect(within(screen.getByRole('dialog')).getByLabelText('Carpeta')).toHaveValue('work')
  })

  it('a new task defaults to General without a filter', async () => {
    render(<App />)
    await userEvent.keyboard('n')
    expect(within(screen.getByRole('dialog')).getByLabelText('Carpeta')).toHaveValue('general')
  })
})

describe('deleting a folder', () => {
  beforeEach(() => seed([task('a', 'general'), task('b', 'work'), task('c', 'work', { date: null })]))

  it('moving keeps every task, clears the filter and focuses General', async () => {
    render(<App />)
    await userEvent.click(tab('work'))
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar carpeta Trabajo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mover 2 tareas a General' }))
    expect(stored().folders.map((f: { id: string }) => f.id)).toEqual(['general'])
    expect(stored().items.map((i: { folderId: string }) => i.folderId)).toEqual(['general', 'general', 'general'])
    expect(tab('work')).toBeNull()
    expect(tab('general')).toHaveAttribute('aria-pressed', 'false')
    expect(blocks()).toHaveLength(2)
    expect(tab('general')).toHaveFocus()
  })

  it('removing needs the second confirmation and deletes exactly the folder tasks', async () => {
    render(<App />)
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 2 tareas' }))
    expect(stored().items).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar 2 tareas' }))
    expect(stored().items.map((i: { id: string }) => i.id)).toEqual(['a'])
    expect(stored().folders.map((f: { id: string }) => f.id)).toEqual(['general'])
  })

  it('General has no delete action', async () => {
    render(<App />)
    await userEvent.click(tab('general'))
    expect(screen.queryByRole('button', { name: /Eliminar carpeta/ })).toBeNull()
    tab('general').focus()
    await userEvent.keyboard('{Delete}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('the N key does nothing while a folder dialog is open', async () => {
    render(<App />)
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.keyboard('n')
    expect(screen.queryByRole('dialog', { name: 'Nueva tarea' })).toBeNull()
  })
})

describe('creating and editing folders', () => {
  it('creates a folder that then shows as a tab', async () => {
    seed([])
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Nueva carpeta' }))
    await userEvent.type(screen.getByLabelText('Nombre'), 'Casa')
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(stored().folders.map((f: { name: string }) => f.name)).toEqual(['General', 'Trabajo', 'Casa'])
    expect(screen.getByRole('button', { name: 'Casa, 0 tareas' })).toBeInTheDocument()
  })

  it('a duplicate name is refused with the error and nothing is saved', async () => {
    seed([])
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Nueva carpeta' }))
    await userEvent.type(screen.getByLabelText('Nombre'), 'trabajo')
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ya existe')
    expect(stored().folders).toHaveLength(2)
  })

  it('recolours and renames an existing folder', async () => {
    seed([task('b', 'work')])
    render(<App />)
    tab('work').focus()
    await userEvent.keyboard('{F2}')
    await userEvent.clear(screen.getByLabelText('Nombre'))
    await userEvent.type(screen.getByLabelText('Nombre'), 'Oficina')
    await userEvent.click(screen.getByRole('radio', { name: FOLDER_COLOR_NAMES['#9a3329'] }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(stored().folders[1]).toMatchObject({ id: 'work', name: 'Oficina', color: '#9a3329' })
  })

  it('General can only be recoloured', async () => {
    seed([])
    render(<App />)
    tab('general').focus()
    await userEvent.keyboard('{F2}')
    await userEvent.click(screen.getByRole('radio', { name: FOLDER_COLOR_NAMES['#4d6e3a'] }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(stored().folders[0]).toMatchObject({ id: 'general', name: 'General', color: '#4d6e3a' })
  })
})

describe('another tab deletes the folder of an open dialog', () => {
  it('N works again once the dialog is gone', async () => {
    seed([task('a', 'general')])
    render(<App />)
    tab('work').focus()
    await userEvent.keyboard('{F2}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    seed([task('a', 'general')], [GENERAL_FOLDER])
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: DEFAULT_STORAGE_KEY })) })
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.keyboard('n')
    expect(screen.getByRole('dialog', { name: /tarea/i })).toBeInTheDocument()
  })
})
