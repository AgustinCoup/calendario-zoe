import { act, renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { applyMotionPref } from '../prefs/motion'
import { usePresence } from './usePresence'

const EXIT = 180
const a = { id: 'a' }
const b = { id: 'b' }

beforeEach(() => {
  vi.useFakeTimers()
  applyMotionPref('on')
  Element.prototype.animate = vi.fn() as unknown as typeof Element.prototype.animate
})
afterEach(() => {
  vi.useRealTimers()
  delete document.documentElement.dataset.motion
})

const mount = (initial: typeof a | null) =>
  renderHook(({ value }: { value: typeof a | null }) => usePresence(value, EXIT), { initialProps: { value: initial } })

describe('usePresence', () => {
  it('shows the value while it is open', () => {
    const { result } = mount(a)
    expect(result.current).toEqual({ shown: a, isClosing: false })
  })

  it('on close keeps the last value for exitMs, then lets go', () => {
    const { result, rerender } = mount(a)
    rerender({ value: null })
    expect(result.current).toEqual({ shown: a, isClosing: true })
    act(() => void vi.advanceTimersByTime(EXIT - 1))
    expect(result.current.shown).toBe(a)
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toEqual({ shown: null, isClosing: false })
  })

  it('reopening during the exit cancels it', () => {
    const { result, rerender } = mount(a)
    rerender({ value: null })
    rerender({ value: a })
    expect(result.current).toEqual({ shown: a, isClosing: false })
    act(() => void vi.advanceTimersByTime(EXIT * 2))
    expect(result.current).toEqual({ shown: a, isClosing: false })
  })

  it('a different value during the exit replaces it at once', () => {
    const { result, rerender } = mount(a)
    rerender({ value: null })
    rerender({ value: b })
    expect(result.current).toEqual({ shown: b, isClosing: false })
    act(() => void vi.advanceTimersByTime(EXIT * 2))
    expect(result.current.shown).toBe(b)
  })

  it('with animations off the layer leaves at once and no timer is ever set', () => {
    applyMotionPref('off')
    const { result, rerender } = mount(a)
    rerender({ value: null })
    expect(result.current).toEqual({ shown: null, isClosing: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('unmounting during the exit clears the timer', () => {
    const { rerender, unmount } = mount(a)
    rerender({ value: null })
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
