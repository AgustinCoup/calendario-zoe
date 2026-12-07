import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { GENERAL_FOLDER } from '../domain/folders'
import { applyMotionPref } from '../prefs/motion'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { THEME_MS, VIEW_SWITCH_EASE, VIEW_SWITCH_MS } from './viewMotion'

// Spec tanda 3 §9.4 and §9.6: the view switch and the theme change are applied at once and only decorated.
let animate: ReturnType<typeof vi.fn>
const cancel = vi.fn()

beforeEach(() => {
  cancel.mockClear()
  animate = vi.fn(() => ({ cancel, playState: 'running', finished: Promise.resolve(), onfinish: null }))
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
  localStorage.clear()
  localStorage.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ version: 2, folders: [GENERAL_FOLDER], items: [] }))
  applyMotionPref('on')
})
afterEach(() => {
  delete document.documentElement.dataset.motion
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.themeSwitching
})

const viewSwitchCalls = () => animate.mock.calls.filter(([, options]) => (options as KeyframeAnimationOptions).duration === VIEW_SWITCH_MS)

describe('the view switch', () => {
  it('is applied at once and the new calendar area fades in (opacity only: no box moves)', async () => {
    render(<App />)
    await userEvent.keyboard('3')
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    const calls = viewSwitchCalls()
    expect(calls).toHaveLength(1)
    const [keyframes, options] = calls[0] as [Keyframe[], KeyframeAnimationOptions]
    expect(keyframes).toEqual([{ opacity: 0.6 }, { opacity: 1 }])
    expect(options.easing).toBe(VIEW_SWITCH_EASE)
  })

  it('the next switch cancels the previous animation; unmounting cancels it too', async () => {
    const { unmount } = render(<App />)
    await userEvent.keyboard('3')
    await userEvent.keyboard('4')
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(viewSwitchCalls()).toHaveLength(2)
    unmount()
    expect(cancel).toHaveBeenCalledTimes(2)
  })

  it('with animations off it is instant and plays nothing', async () => {
    applyMotionPref('off')
    render(<App />)
    await userEvent.keyboard('3')
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    expect(viewSwitchCalls()).toHaveLength(0)
  })

  it('choosing the view already shown plays nothing', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Mes' }))
    expect(viewSwitchCalls()).toHaveLength(0)
  })
})

describe('the theme change', () => {
  const pick = async () => {
    await userEvent.click(screen.getByRole('button', { name: /apariencia/i }))
    await userEvent.click(screen.getByRole('radio', { name: /oscuro/i }))
  }

  it('is applied at once and flags <html> for the colour cross-fade, then clears the flag', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      render(<App />)
      await pick()
      expect(document.documentElement.dataset.theme).toBe('dark')
      expect(document.documentElement).toHaveAttribute('data-theme-switching')
      vi.advanceTimersByTime(THEME_MS)
      expect(document.documentElement).not.toHaveAttribute('data-theme-switching')
    } finally {
      vi.useRealTimers()
    }
  })

  it('with animations off it is instant: the flag is never set', async () => {
    applyMotionPref('off')
    render(<App />)
    await pick()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement).not.toHaveAttribute('data-theme-switching')
  })

  it('unmounting clears the flag', async () => {
    const { unmount } = render(<App />)
    await pick()
    unmount()
    expect(document.documentElement).not.toHaveAttribute('data-theme-switching')
  })
})
