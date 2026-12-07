import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { GENERAL_FOLDER } from '../domain/folders'
import { applyMotionPref } from '../prefs/motion'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { endViewTransition } from './viewTransition'

// Spec tanda 3 §9.4 and §9.6: a view switch and a theme change run as View Transitions; animations off: instant.
type Callback = () => void
let callbacks: Callback[]
let start: ReturnType<typeof vi.fn>

beforeEach(() => {
  callbacks = []
  start = vi.fn((callback: Callback) => {
    callbacks.push(callback)
    return { ready: Promise.resolve(), finished: new Promise(() => undefined), skipTransition: vi.fn() }
  })
  document.startViewTransition = start as unknown as typeof document.startViewTransition
  localStorage.clear()
  localStorage.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [] }))
  applyMotionPref('on')
})
afterEach(() => {
  endViewTransition()
  // @ts-expect-error the test removes what it installed
  delete document.startViewTransition
  delete document.documentElement.dataset.motion
  delete document.documentElement.dataset.vt
  delete document.documentElement.dataset.theme
})

describe('the view switch', () => {
  it('is applied inside one view transition, exactly once', async () => {
    render(<App />)
    await userEvent.keyboard('3')
    expect(start).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.vt).toBe('view')
    expect(screen.getAllByRole('gridcell')).toHaveLength(42) // not yet: the browser applies it after capturing
    act(() => callbacks[0]())
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    expect(screen.getByRole('button', { name: '2 sem' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('two quick switches both land: the last one wins and nothing is applied twice', async () => {
    render(<App />)
    await userEvent.keyboard('3')
    await userEvent.keyboard('4')
    act(() => callbacks.forEach((callback) => callback()))
    expect(screen.getAllByRole('gridcell')).toHaveLength(21)
    expect(screen.getByRole('button', { name: '3 sem' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a quick switch back to the month is not mistaken for "already there"', async () => {
    render(<App />)
    await userEvent.keyboard('2')
    await userEvent.keyboard('1')
    act(() => callbacks.forEach((callback) => callback()))
    expect(screen.getAllByRole('gridcell')).toHaveLength(42)
    expect(screen.getByRole('button', { name: 'Mes' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('with animations off it is instant and uses no transition', async () => {
    applyMotionPref('off')
    render(<App />)
    await userEvent.keyboard('3')
    expect(start).not.toHaveBeenCalled()
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
  })

  it('choosing the view already shown starts nothing', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Mes' }))
    expect(start).not.toHaveBeenCalled()
  })
})

describe('the theme change', () => {
  const pick = async () => {
    await userEvent.click(screen.getByRole('button', { name: /apariencia/i }))
    await userEvent.click(screen.getByRole('radio', { name: /oscuro|noche|dark/i }))
  }

  it('is applied inside a theme transition and changes only colours', async () => {
    render(<App />)
    await pick()
    expect(start).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.vt).toBe('theme')
    act(() => callbacks[0]())
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('with animations off it is instant', async () => {
    applyMotionPref('off')
    render(<App />)
    await pick()
    expect(start).not.toHaveBeenCalled()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
