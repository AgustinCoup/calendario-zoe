import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MOTION_PREFS_KEY } from '../prefs/motion'
import { MotionToggle } from './MotionToggle'

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.motion
})
afterEach(() => localStorage.clear())

const button = () => screen.getByRole('button', { name: /^Animaciones:/ })

describe('MotionToggle', () => {
  it('starts on "sistema" and names its state', () => {
    render(<MotionToggle />)
    expect(button()).toHaveAccessibleName('Animaciones: sistema')
  })

  it('cycles sistema -> activadas -> desactivadas -> sistema, mirrors it on <html> and announces it politely', async () => {
    render(<MotionToggle />)
    const live = screen.getByRole('status')
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(live).toHaveTextContent('')

    await userEvent.click(button())
    expect(button()).toHaveAccessibleName('Animaciones: activadas')
    expect(document.documentElement.dataset.motion).toBe('on')
    expect(live).toHaveTextContent('Animaciones: activadas')

    await userEvent.click(button())
    expect(button()).toHaveAccessibleName('Animaciones: desactivadas')
    expect(document.documentElement.dataset.motion).toBe('off')
    expect(live).toHaveTextContent('Animaciones: desactivadas')

    await userEvent.click(button())
    expect(button()).toHaveAccessibleName('Animaciones: sistema')
    expect(document.documentElement.dataset.motion).toBe('system')
  })

  it('persists the choice and starts from it on the next mount', async () => {
    const first = render(<MotionToggle />)
    await userEvent.click(button())
    expect(localStorage.getItem(MOTION_PREFS_KEY)).toContain('"on"')
    first.unmount()

    document.documentElement.dataset.motion = 'on' // what initMotionPref does at start-up
    render(<MotionToggle />)
    expect(button()).toHaveAccessibleName('Animaciones: activadas')
  })

  it('is a real button reachable with the keyboard', async () => {
    render(<MotionToggle />)
    await userEvent.tab()
    expect(button()).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(button()).toHaveAccessibleName('Animaciones: activadas')
  })
})
