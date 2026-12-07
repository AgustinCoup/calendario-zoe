import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GENERAL_FOLDER } from '../domain/folders'
import { applyMotionPref } from '../prefs/motion'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { EXIT_MS } from './viewMotion'

// Spec tanda 3 §9.5: the layers leave with an exit; focus is back at the START of the close; Esc layering unchanged.
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const cell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${today()}"]`)!
const task = (id: string) => cell().querySelector<HTMLElement>(`[data-item-id="${id}"]`)!
const popover = () => document.querySelector<HTMLElement>('.popover')
const dayBackdrop = () => document.querySelector<HTMLElement>('.day-backdrop')
const formBackdrop = () => document.querySelector<HTMLElement>('.form-backdrop')
const exitOver = { timeout: EXIT_MS * 10 }

const item = (id: string, title: string, createdAt: number) => ({ id, title, date: today(), folderId: 'general', done: false, createdAt })

beforeEach(() => {
  applyMotionPref('on')
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [item('a', 'Primera', 1), item('b', 'Segunda', 2)] }),
  )
})
afterEach(() => delete document.documentElement.dataset.motion)

describe('the popover', () => {
  it('stays for its exit, inert and hidden, while focus is already back on the task', async () => {
    render(<App />)
    await userEvent.click(task('a'))
    await userEvent.keyboard('{Escape}')
    const leaving = popover()!
    expect(leaving).not.toBeNull()
    expect(leaving).toHaveAttribute('inert')
    expect(leaving).toHaveAttribute('aria-hidden', 'true')
    expect(leaving).toHaveAttribute('data-closing', 'true')
    expect(task('a')).toHaveFocus()
    await waitFor(() => expect(popover()).toBeNull(), exitOver)
  })

  it('a new open during the exit replaces it at once', async () => {
    render(<App />)
    await userEvent.click(task('a'))
    await userEvent.keyboard('{Escape}')
    await userEvent.click(task('b'))
    expect(document.querySelectorAll('.popover')).toHaveLength(1)
    expect(popover()).toHaveAccessibleName('Segunda')
    expect(popover()).not.toHaveAttribute('inert')
    await new Promise((resolve) => setTimeout(resolve, EXIT_MS * 2))
    expect(popover()).toHaveAccessibleName('Segunda')
  })

  it('with animations off it is gone at once', async () => {
    applyMotionPref('off')
    render(<App />)
    await userEvent.click(task('a'))
    await userEvent.keyboard('{Escape}')
    expect(popover()).toBeNull()
  })
})

describe('the day panel', () => {
  it('plays its exit inert and hidden, focus back on its cell from the first moment', async () => {
    render(<App />)
    await userEvent.click(cell())
    await userEvent.keyboard('{Escape}')
    const leaving = dayBackdrop()!
    expect(leaving).toHaveAttribute('inert')
    expect(leaving).toHaveAttribute('aria-hidden', 'true')
    expect(cell()).toHaveFocus()
    await waitFor(() => expect(dayBackdrop()).toBeNull(), exitOver)
  })

  it('keeps showing the day tasks while it leaves', async () => {
    render(<App />)
    await userEvent.click(cell())
    await userEvent.keyboard('{Escape}')
    expect(within(dayBackdrop()!).getByText('Primera')).toBeInTheDocument()
  })

  it('Esc layering: the day answers the next Esc even while the popover above it is still leaving', async () => {
    render(<App />)
    await userEvent.click(cell())
    await userEvent.click(within(dayBackdrop()!).getByText('Primera'))
    await userEvent.keyboard('{Escape}') // popover
    expect(popover()).toHaveAttribute('data-closing', 'true')
    expect(dayBackdrop()).not.toHaveAttribute('inert')
    await userEvent.keyboard('{Escape}') // day
    expect(dayBackdrop()).toHaveAttribute('inert')
    await waitFor(() => expect(document.querySelector('.day-panel')).toBeNull(), exitOver)
  })
})

describe('the form', () => {
  it('plays its exit inert and hidden, focus back where it was', async () => {
    render(<App />)
    task('a').focus()
    await userEvent.keyboard('n')
    expect(screen.getByRole('dialog', { name: 'Nueva tarea' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    const leaving = formBackdrop()!
    expect(leaving).toHaveAttribute('inert')
    expect(leaving).toHaveAttribute('aria-hidden', 'true')
    expect(task('a')).toHaveFocus()
    await waitFor(() => expect(formBackdrop()).toBeNull(), exitOver)
  })

  it('a form opened during the exit is a fresh one', async () => {
    render(<App />)
    await userEvent.keyboard('n')
    await userEvent.type(screen.getByLabelText('Título'), 'Algo')
    await userEvent.keyboard('{Escape}')
    await userEvent.keyboard('n')
    expect(document.querySelectorAll('.form-backdrop')).toHaveLength(1)
    expect(formBackdrop()).not.toHaveAttribute('inert')
    expect(screen.getByLabelText('Título')).toHaveValue('')
  })
})

it('unmounting during an exit leaves nothing running', async () => {
  const { unmount } = render(<App />)
  await userEvent.click(task('a'))
  await userEvent.keyboard('{Escape}')
  unmount()
  await new Promise((resolve) => setTimeout(resolve, EXIT_MS * 2))
  expect(document.querySelector('.popover')).toBeNull()
})
