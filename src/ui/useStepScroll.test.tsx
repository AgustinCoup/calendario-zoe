import { act, renderHook } from '@testing-library/react'
import { WHEEL_QUIET_MS, useStepScroll } from './useStepScroll'

const STEP_MS = 400

interface FakeWheel {
  deltaY: number
  deltaX: number
  deltaMode: number
  ctrlKey: boolean
  timeStamp: number
  preventDefault: () => void
}

const wheel = (deltaY: number, timeStamp: number, over: Partial<FakeWheel> = {}): FakeWheel =>
  ({ deltaY, deltaX: 0, deltaMode: 0, ctrlKey: false, timeStamp, preventDefault: vi.fn(), ...over })

function setup(enabled = true, stepMs: number | (() => number) = STEP_MS) {
  const onStep = vi.fn()
  const hook = renderHook((props: { enabled: boolean }) => useStepScroll({ enabled: props.enabled, onStep, stepMs }), {
    initialProps: { enabled },
  })
  const send = (e: FakeWheel) => act(() => hook.result.current.handlers.onWheel(e as unknown as WheelEvent))
  return { onStep, send, hook }
}

describe('useStepScroll wheel', () => {
  it('turns one mouse notch into exactly one step, downward = +1', () => {
    const { onStep, send } = setup()
    const e = wheel(100, 1000)
    send(e)
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(onStep).toHaveBeenCalledWith(1)
    expect(e.preventDefault).toHaveBeenCalled()
  })

  it('steps backwards for an upward wheel', () => {
    const { onStep, send } = setup()
    send(wheel(-100, 1000))
    expect(onStep).toHaveBeenCalledWith(-1)
  })

  it('accumulates small trackpad deltas up to the threshold before stepping', () => {
    const { onStep, send } = setup()
    send(wheel(10, 1000))
    send(wheel(10, 1016))
    expect(onStep).not.toHaveBeenCalled()
    send(wheel(30, 1032))
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('absorbs the whole inertial tail of a gesture as a single step', () => {
    const { onStep, send } = setup()
    // 1.5 s of events 16 ms apart, longer than the animation: still one gesture.
    for (let t = 1000; t < 2500; t += 16) send(wheel(60, t))
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('starts a new gesture after a quiet gap, once the animation is over', () => {
    const { onStep, send } = setup()
    send(wheel(100, 1000))
    send(wheel(100, 1500)) // quiet gap, animation (400 ms) over
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('ignores a new gesture that arrives while the animation is still running', () => {
    const { onStep, send } = setup()
    send(wheel(100, 1000))
    send(wheel(100, 1200)) // 200 ms later: past the quiet gap, inside the 400 ms animation
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('resets the accumulated delta when the direction flips', () => {
    const { onStep, send } = setup()
    send(wheel(30, 1000))
    send(wheel(-30, 1016))
    send(wheel(-30, 1032))
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(onStep).toHaveBeenCalledWith(-1)
  })

  it('does not lock for the animation when stepMs is 0 (reduced motion)', () => {
    const { onStep, send } = setup(true, () => 0)
    send(wheel(100, 1000))
    send(wheel(100, 1200))
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('does nothing and never prevents default while disabled', () => {
    const { onStep, send } = setup(false)
    const e = wheel(100, 1000)
    send(e)
    expect(onStep).not.toHaveBeenCalled()
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it('follows `enabled` as it changes', () => {
    const { onStep, send, hook } = setup(false)
    hook.rerender({ enabled: true })
    send(wheel(100, 1000))
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('leaves horizontal wheels and pinch-zoom (ctrl) alone', () => {
    const { onStep, send } = setup()
    const horizontal = wheel(10, 1000, { deltaX: 100 })
    const zoom = wheel(100, 1600, { ctrlKey: true })
    send(horizontal)
    send(zoom)
    expect(onStep).not.toHaveBeenCalled()
    expect(horizontal.preventDefault).not.toHaveBeenCalled()
    expect(zoom.preventDefault).not.toHaveBeenCalled()
  })

  it('counts line-mode deltas (Firefox) in pixels', () => {
    const { onStep, send } = setup()
    send(wheel(3, 1000, { deltaMode: 1 }))
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('listens to real, non-passive wheel events on the element given to `ref`', () => {
    const { hook, onStep } = setup()
    const el = document.createElement('div')
    act(() => hook.result.current.ref(el))
    const e = new WheelEvent('wheel', { deltaY: 100, cancelable: true })
    el.dispatchEvent(e)
    expect(onStep).toHaveBeenCalledWith(1)
    expect(e.defaultPrevented).toBe(true)
    act(() => hook.result.current.ref(null))
    const afterDetach = new WheelEvent('wheel', { deltaY: 100, cancelable: true })
    el.dispatchEvent(afterDetach)
    expect(afterDetach.defaultPrevented).toBe(false)
  })
})

describe('useStepScroll isIgnored', () => {
  it('leaves an ignored wheel completely alone (no step, no preventDefault)', () => {
    const onStep = vi.fn()
    const hook = renderHook(() => useStepScroll({ enabled: true, onStep, stepMs: STEP_MS, isIgnored: () => true }))
    const e = wheel(100, 1000)
    act(() => hook.result.current.handlers.onWheel(e as unknown as WheelEvent))
    expect(onStep).not.toHaveBeenCalled()
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it('an ignored event still counts as part of the gesture: plain deltas right after it add no step', () => {
    const onStep = vi.fn()
    let ignore = true
    const hook = renderHook(() => useStepScroll({ enabled: true, onStep, stepMs: STEP_MS, isIgnored: () => ignore }))
    const send = (e: FakeWheel) => act(() => hook.result.current.handlers.onWheel(e as unknown as WheelEvent))
    send(wheel(100, 1000))
    ignore = false
    // Within the quiet gap of the ignored event: the same gesture, so (documented) it is absorbed: 0 steps.
    send(wheel(100, 1100))
    send(wheel(100, 1200))
    expect(onStep).not.toHaveBeenCalled()
    // A pause longer than the quiet gap ends the gesture: the next one steps once.
    send(wheel(100, 1200 + 151))
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('an ignored event is seen even when it is not a vertical wheel (deltaY 0)', () => {
    const isIgnored = vi.fn(() => true)
    const hook = renderHook(() => useStepScroll({ enabled: true, onStep: vi.fn(), stepMs: STEP_MS, isIgnored }))
    act(() => hook.result.current.handlers.onWheel(wheel(0, 1000, { deltaX: 80 }) as unknown as WheelEvent))
    expect(isIgnored).toHaveBeenCalled()
  })
})

describe('useStepScroll gesture lock', () => {
  it('a gesture that starts while a step animates is absorbed whole, even the part after the animation', () => {
    const { onStep, send } = setup()
    send(wheel(20, 1000))
    send(wheel(20, 1030)) // 40 px: one step, animation (400 ms) until 1430
    // A slow frame opened a 180 ms gap (a "new" gesture) inside the animation; it goes on past its end.
    for (let t = 1210; t < 1700; t += 40) send(wheel(20, t))
    expect(onStep).toHaveBeenCalledTimes(1)
  })
})

describe('useStepScroll trackpad follow', () => {
  const LIMIT = 600
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function setupFollow(stepMs: number | (() => number) = STEP_MS, limit = LIMIT) {
    const onStep = vi.fn()
    const onFollow = vi.fn()
    let enabled = true
    const hook = renderHook(() => useStepScroll({ enabled, onStep, stepMs, onFollow, followLimitPx: () => limit }))
    let now = 1000
    /** Sends trackpad deltas `gapMs` apart (real time advances with them), then lets `afterMs` pass. */
    const swipe = (deltas: number[], gapMs = 16, afterMs = 0) => {
      for (const d of deltas) {
        act(() => hook.result.current.handlers.onWheel(wheel(d, now) as unknown as WheelEvent))
        now += gapMs
        act(() => vi.advanceTimersByTime(gapMs))
      }
      act(() => vi.advanceTimersByTime(afterMs))
    }
    const disable = () => {
      enabled = false
      hook.rerender()
    }
    return { onStep, onFollow, swipe, hook, disable }
  }

  const offsets = (onFollow: ReturnType<typeof vi.fn>) => onFollow.mock.calls.map((c) => c[0] as number)

  it('the content follows a trackpad gesture and nothing steps while it goes on', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe([4.5, 4.5, 6, 8])
    expect(offsets(onFollow)).toEqual([4.5, 9, 15, 23])
    expect(onStep).not.toHaveBeenCalled()
  })

  it('past 25 % of the pane it steps exactly once when the gesture ends (the quiet gap)', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe(Array(20).fill(8)) // 160 px >= 0.25 x 600
    expect(onStep).not.toHaveBeenCalled()
    swipe([], 0, WHEEL_QUIET_MS)
    expect(onStep).toHaveBeenCalledExactlyOnceWith(1)
    expect(offsets(onFollow)).not.toContain(0)
  })

  it('under 25 % it springs back to 0 with no step', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe(Array(10).fill(-8), 16, WHEEL_QUIET_MS) // -80 px < 150
    expect(onStep).not.toHaveBeenCalled()
    expect(offsets(onFollow).at(-1)).toBe(0)
  })

  it('the offset is clamped to one pane, and a long swipe with its inertia still steps once', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe(Array(150).fill(8), 10) // 1200 px over 1.5 s
    expect(Math.max(...offsets(onFollow))).toBe(LIMIT)
    swipe([], 0, WHEEL_QUIET_MS)
    // The tail of the same swipe, right after the step: absorbed (it starts inside the step's animation).
    swipe(Array(60).fill(3), 16, WHEEL_QUIET_MS)
    expect(onStep).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('a gesture that turns back follows back, and its final offset decides', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe([...Array(10).fill(8), ...Array(40).fill(-8)], 16, WHEEL_QUIET_MS) // +80 then -320: net -240
    expect(Math.min(...offsets(onFollow))).toBe(-240)
    expect(onStep).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it('a mouse notch still steps at once, with no follow', () => {
    const { onStep, onFollow, swipe } = setupFollow()
    swipe([100])
    expect(onStep).toHaveBeenCalledExactlyOnceWith(1)
    expect(onFollow).not.toHaveBeenCalled()
  })

  it('with animations off (stepMs 0) nothing follows: the trackpad steps at once, like a mouse', () => {
    const { onStep, onFollow, swipe } = setupFollow(() => 0)
    swipe([4.5, 4.5, 8, 8, 8, 8, 8])
    expect(onFollow).not.toHaveBeenCalled()
    expect(onStep).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('nothing follows while the pane has no height (not laid out yet)', () => {
    const { onStep, onFollow, swipe } = setupFollow(STEP_MS, 0)
    swipe([4.5, 4.5, 8, 8, 8, 8, 8])
    expect(onFollow).not.toHaveBeenCalled()
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('springs back with no step when stepping got disabled before the gesture ended', () => {
    const { onStep, onFollow, swipe, disable } = setupFollow()
    swipe(Array(30).fill(8))
    disable()
    swipe([], 0, WHEEL_QUIET_MS)
    expect(onStep).not.toHaveBeenCalled()
    expect(offsets(onFollow).at(-1)).toBe(0)
  })

  it('cancels the pending end of a gesture on unmount: no late step', () => {
    const { onStep, swipe, hook } = setupFollow()
    swipe(Array(30).fill(8))
    hook.unmount()
    act(() => vi.advanceTimersByTime(WHEEL_QUIET_MS * 2))
    expect(onStep).not.toHaveBeenCalled()
  })

  it('a block taking over the wheel mid-gesture (isIgnored) springs the content back', () => {
    const onStep = vi.fn()
    const onFollow = vi.fn()
    let ignore = false
    const hook = renderHook(() => useStepScroll({ enabled: true, onStep, stepMs: STEP_MS, onFollow, followLimitPx: () => LIMIT, isIgnored: () => ignore }))
    const send = (d: number, t: number) => act(() => hook.result.current.handlers.onWheel(wheel(d, t) as unknown as WheelEvent))
    send(4.5, 1000)
    send(8, 1016)
    ignore = true
    send(8, 1032)
    expect(onFollow).toHaveBeenLastCalledWith(0)
    act(() => vi.advanceTimersByTime(WHEEL_QUIET_MS * 2))
    expect(onStep).not.toHaveBeenCalled()
  })
})
