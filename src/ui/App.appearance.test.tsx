import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GENERAL_FOLDER } from '../domain/folders'
import { applyAppearance, loadFont, loadTheme } from '../prefs/appearancePref'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const cell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${today()}"]`)!
const openButton = () => screen.getByRole('button', { name: 'Apariencia' })
const panel = () => screen.queryByRole('dialog', { name: 'Apariencia' })

beforeEach(() => {
  localStorage.clear()
  applyAppearance('forest', 'lora')
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Tarea de prueba', date: today(), folderId: 'general', done: false, createdAt: 1 }],
    }),
  )
})

describe('appearance panel in the app', () => {
  it('opens from the top bar, applies a theme at once to <html> and saves it', async () => {
    render(<App />)
    await userEvent.click(openButton())
    await userEvent.click(screen.getByRole('radio', { name: 'Oscuro' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(loadTheme()).toBe('dark')
    await userEvent.click(screen.getByRole('radio', { name: 'Azulado claro' }))
    expect(document.documentElement.dataset.theme).toBe('blue')
    expect(loadTheme()).toBe('blue')
    expect(loadFont()).toBe('lora')
  })

  it('starts from the saved theme', () => {
    localStorage.setItem('calendario-zoe:prefs:v1', JSON.stringify({ version: 1, theme: 'dark' }))
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('toggles with its button and Esc closes it, returning the focus to the button', async () => {
    render(<App />)
    await userEvent.click(openButton())
    expect(panel()).not.toBeNull()
    expect(openButton()).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    expect(panel()).toBeNull()
    expect(openButton()).toHaveFocus()
    await userEvent.click(openButton())
    await userEvent.click(openButton())
    expect(panel()).toBeNull()
  })

  it('Esc closes it even after the focus left the panel', async () => {
    render(<App />)
    await userEvent.click(openButton())
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard('{Escape}')
    expect(panel()).toBeNull()
  })

  it('is a layer: with it open the Esc of a popover closes only the popover', async () => {
    render(<App />)
    await userEvent.click(openButton())
    await userEvent.click(within(cell()).getByText('Tarea de prueba'))
    expect(screen.getByRole('dialog', { name: /Tarea de prueba/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /Tarea de prueba/ })).toBeNull()
    expect(panel()).not.toBeNull()
  })

  it('closes when annotate mode starts and the button is hidden there', async () => {
    render(<App />)
    await userEvent.click(openButton())
    await userEvent.click(screen.getByRole('button', { name: 'Modo anotar' }))
    expect(panel()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Apariencia' })).toBeNull()
  })

  it('disables the scroll steps while it is open and brings them back when it closes', async () => {
    render(<App />)
    const heading = () => screen.getByRole('heading', { level: 1 }).textContent
    const before = heading()
    await userEvent.click(openButton())
    fireEvent.wheel(screen.getByRole('grid'), { deltaY: 100 })
    expect(heading()).toBe(before)
    await userEvent.keyboard('{Escape}')
    fireEvent.wheel(screen.getByRole('grid'), { deltaY: 100 })
    expect(heading()).not.toBe(before)
  })

  it('a theme change leaves an open popover, day panel or form open', async () => {
    render(<App />)
    await userEvent.click(openButton())
    const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

    await userEvent.click(within(cell()).getByText('Tarea de prueba'))
    choose('Oscuro')
    expect(screen.getByRole('dialog', { name: /Tarea de prueba/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(cell())
    expect(document.querySelector('.day-panel')).not.toBeNull()
    choose('Azulado claro')
    expect(document.querySelector('.day-panel')).not.toBeNull()
    await userEvent.click(within(document.querySelector<HTMLElement>('.day-panel')!).getByRole('button', { name: 'Nueva tarea' }))
    choose('Bosque')
    expect(screen.getByRole('dialog', { name: 'Nueva tarea' })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('forest')
  })
})
