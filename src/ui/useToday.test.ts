import { act, renderHook } from '@testing-library/react'
import { useToday } from './useToday'

const at = (iso: string) => new Date(iso)

describe('useToday', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('starts as the local date of the injected clock', () => {
    const { result } = renderHook(() => useToday(() => at('2026-11-24T10:00:00')))
    expect(result.current).toBe('2026-11-24')
  })

  it('moves to the next day at midnight, and again the night after', () => {
    vi.setSystemTime(at('2026-11-24T23:59:00'))
    const { result } = renderHook(() => useToday(() => new Date()))
    expect(result.current).toBe('2026-11-24')
    act(() => vi.advanceTimersByTime(30_000))
    expect(result.current).toBe('2026-11-24')
    act(() => vi.advanceTimersByTime(31_000))
    expect(result.current).toBe('2026-11-25')
    act(() => vi.advanceTimersByTime(24 * 60 * 60 * 1000))
    expect(result.current).toBe('2026-11-26')
  })

  it('catches up when the tab becomes visible after sleeping through midnight', () => {
    vi.setSystemTime(at('2026-11-24T22:00:00'))
    const { result } = renderHook(() => useToday(() => new Date()))
    // A suspended page: the clock moves on, the timer never fires.
    vi.setSystemTime(at('2026-11-25T08:00:00'))
    expect(result.current).toBe('2026-11-24')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-11-25')
  })

  it('ignores visibilitychange while the page is hidden', () => {
    vi.setSystemTime(at('2026-11-24T22:00:00'))
    const { result } = renderHook(() => useToday(() => new Date()))
    vi.setSystemTime(at('2026-11-25T08:00:00'))
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-11-24')
    state.mockRestore()
  })

  it('keeps the same value (no re-render) when the date has not changed', () => {
    vi.setSystemTime(at('2026-11-24T10:00:00'))
    let renders = 0
    renderHook(() => {
      renders++
      return useToday(() => new Date())
    })
    const before = renders
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(renders).toBe(before)
  })

  it('stops its timer and listener on unmount', () => {
    vi.setSystemTime(at('2026-11-24T23:59:00'))
    const { unmount } = renderHook(() => useToday(() => new Date()))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
