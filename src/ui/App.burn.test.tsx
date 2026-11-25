import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { todayKey } from '../domain/dates'
import { GENERAL_FOLDER } from '../domain/folders'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const TODAY = todayKey()
const task = (id: string, folderId: string, over: Record<string, unknown> = {}) => ({
  id, title: `Tarea ${id}`, date: TODAY, folderId, done: false, createdAt: 1, ...over,
})
const seed = (items: object[]) => localStorage.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ version: 2, folders: [GENERAL_FOLDER, work], items }))
const stored = () => JSON.parse(localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '{}')
const tab = (id: string) => document.querySelector<HTMLElement>(`[data-folder-tab="${id}"]`)!
const ghosts = () => document.querySelectorAll<HTMLElement>('[data-testid="burn-ghost"]')
const live = () => screen.getByRole('status', { name: 'Tareas eliminadas' })
const OLD_RECT = { left: 11, top: 22, width: 133, height: 25, right: 144, bottom: 47, x: 11, y: 22 } as DOMRect

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(OLD_RECT)
})
afterEach(() => {
  vi.restoreAllMocks()
  delete document.documentElement.dataset.motion
})

async function deleteFromPopover() {
  await userEvent.click(screen.getByTestId('task-block'))
  await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
}

describe('deleting one task', () => {
  it('removes the data at once, leaves a ghost on the old rect and announces it', async () => {
    seed([task('a', 'general')])
    render(<App />)
    await deleteFromPopover()
    expect(stored().items).toEqual([])
    expect(screen.queryByTestId('task-block')).toBeNull()
    expect(ghosts()).toHaveLength(1)
    expect(ghosts()[0].style.left).toBe('11px')
    expect(ghosts()[0]).toHaveTextContent('Tarea a')
    expect(live()).toHaveTextContent('Tarea eliminada')
  })

  it('without animations there is no ghost, but the action is still announced', async () => {
    document.documentElement.dataset.motion = 'off'
    seed([task('a', 'general')])
    render(<App />)
    await deleteFromPopover()
    expect(stored().items).toEqual([])
    expect(ghosts()).toHaveLength(0)
    expect(live()).toHaveTextContent('Tarea eliminada')
  })

  it('leaves no ghost behind when the app unmounts', async () => {
    seed([task('a', 'general')])
    const view = render(<App />)
    await deleteFromPopover()
    view.unmount()
    expect(ghosts()).toHaveLength(0)
  })
})

describe('deleting a folder with its tasks', () => {
  const openDelete = async () => {
    await userEvent.click(tab('work'))
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar carpeta Trabajo' }))
  }

  it('burns the rendered tasks (at most six), deletes them all at once and announces the count', async () => {
    seed([task('keep', 'general'), ...Array.from({ length: 8 }, (_, i) => task(`w${i}`, 'work'))])
    render(<App />)
    await openDelete()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 8 tareas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar 8 tareas' }))
    expect(stored().items.map((i: { id: string }) => i.id)).toEqual(['keep'])
    expect(ghosts()).toHaveLength(6)
    expect(live()).toHaveTextContent('8 tareas eliminadas')
  })

  it('moving the tasks burns nothing and announces nothing', async () => {
    seed([task('b', 'work')])
    render(<App />)
    await openDelete()
    await userEvent.click(screen.getByRole('button', { name: 'Mover 1 tarea a General' }))
    expect(ghosts()).toHaveLength(0)
    expect(live()).toBeEmptyDOMElement()
  })

  it('tasks that are not rendered (another month) get no ghost but are still deleted and counted', async () => {
    seed([task('far', 'work', { date: '2001-01-05' }), task('b', 'work')])
    render(<App />)
    tab('work').focus() // the strip panel stays closed, so the far-away task has no chip either
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 2 tareas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar 2 tareas' }))
    expect(stored().items).toEqual([])
    expect(ghosts()).toHaveLength(1)
    expect(live()).toHaveTextContent('2 tareas eliminadas')
  })

  it('an empty folder is removed silently', async () => {
    seed([])
    render(<App />)
    await openDelete()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar carpeta' }))
    expect(ghosts()).toHaveLength(0)
    expect(live()).toBeEmptyDOMElement()
  })
})
