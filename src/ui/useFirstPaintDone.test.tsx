import { act, renderHook } from '@testing-library/react'
import { useFirstPaintDone } from './useFirstPaintDone'

let frames: FrameRequestCallback[] = []
const runFrame = () => {
  const due = frames
  frames = []
  act(() => due.forEach((run) => run(0)))
}

beforeEach(() => {
  frames = []
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => vi.unstubAllGlobals())

describe('useFirstPaintDone', () => {
  it('stays false until ready, and then until a whole frame has been drawn with the ready state', () => {
    const { result, rerender } = renderHook(({ ready }) => useFirstPaintDone(ready), { initialProps: { ready: false } })
    runFrame()
    expect(result.current).toBe(false)
    rerender({ ready: true })
    runFrame() // the frame that draws the ready state
    expect(result.current).toBe(false)
    runFrame()
    expect(result.current).toBe(true)
  })

  it('stays true once set', () => {
    const { result, rerender } = renderHook(({ ready }) => useFirstPaintDone(ready), { initialProps: { ready: true } })
    runFrame()
    runFrame()
    rerender({ ready: false })
    expect(result.current).toBe(true)
  })

  it('cancels its pending frame on unmount', () => {
    const { unmount } = renderHook(() => useFirstPaintDone(true))
    unmount()
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })
})
