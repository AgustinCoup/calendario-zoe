import { fireEvent, render } from '@testing-library/react'
import { WeekStepper, WEEK_STEP_MS } from './WeekStepper'

const calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = []
beforeEach(() => {
  calls.length = 0
  Element.prototype.animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    calls.push({ keyframes, options })
    return { cancel: vi.fn(), playState: 'running' } as unknown as Animation
  }) as unknown as typeof Element.prototype.animate
})
afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate
  delete document.documentElement.dataset.motion
})

const ui = (week: string, onShift = vi.fn(), enabled = true) => (
  <WeekStepper firstWeek={week} enabled={enabled} onShift={onShift}>
    <div data-testid="inner" />
  </WeekStepper>
)

describe('WeekStepper', () => {
  it('slides the weeks in from below for a step forward and from above for one back', () => {
    const { rerender } = render(ui('2026-11-30'))
    expect(calls).toHaveLength(0)
    rerender(ui('2026-12-07'))
    expect(calls).toHaveLength(1)
    expect(calls[0].options.duration).toBe(WEEK_STEP_MS)
    rerender(ui('2026-11-30'))
    expect(String(calls[1].keyframes[0].transform)).not.toBe(String(calls[0].keyframes[0].transform))
  })

  it('does not animate when animations are off, but still steps', () => {
    document.documentElement.dataset.motion = 'off'
    const onShift = vi.fn()
    const { rerender, container } = render(ui('2026-11-30', onShift))
    rerender(ui('2026-12-07', onShift))
    expect(calls).toHaveLength(0)
    fireEvent.wheel(container.firstElementChild!, { deltaY: 100 })
    expect(onShift).toHaveBeenCalledWith(1)
  })

  it('does not animate when only the number of rows changes (same first week)', () => {
    const { rerender } = render(ui('2026-11-30'))
    rerender(ui('2026-11-30'))
    expect(calls).toHaveLength(0)
  })

  it('leaves the wheel alone while disabled', () => {
    const onShift = vi.fn()
    const { container } = render(ui('2026-11-30', onShift, false))
    fireEvent.wheel(container.firstElementChild!, { deltaY: 100 })
    expect(onShift).not.toHaveBeenCalled()
  })

  it('steps once for a long inertial gesture started over a day timeline', () => {
    const onShift = vi.fn()
    const { container } = render(
      <WeekStepper firstWeek="2026-11-30" enabled onShift={onShift}>
        <div className="week-scroll"><span data-testid="deep" /></div>
      </WeekStepper>,
    )
    const deep = container.querySelector('[data-testid="deep"]')!
    for (let i = 0; i < 25; i++) fireEvent.wheel(deep, { deltaY: 20 })
    expect(onShift).toHaveBeenCalledTimes(1)
    expect(onShift).toHaveBeenCalledWith(1)
  })

  it('Shift+wheel over a timeline scrolls it vertically and never steps (Chromium sends it as deltaX)', () => {
    const onShift = vi.fn()
    const { container } = render(
      <WeekStepper firstWeek="2026-11-30" enabled onShift={onShift}>
        <div className="week-scroll"><span data-testid="deep" /></div>
      </WeekStepper>,
    )
    const scroller = container.querySelector<HTMLElement>('.week-scroll')!
    const deep = container.querySelector('[data-testid="deep"]')!
    fireEvent.wheel(deep, { deltaY: 100, shiftKey: true })
    expect(scroller.scrollTop).toBe(100)
    fireEvent.wheel(deep, { deltaX: 60, deltaY: 0, shiftKey: true })
    expect(scroller.scrollTop).toBe(160)
    expect(onShift).not.toHaveBeenCalled()
  })

  it('leaves the wheel to a block that is being resized', () => {
    const onShift = vi.fn()
    const { container } = render(
      <WeekStepper firstWeek="2026-11-30" enabled onShift={onShift}>
        <div className="task resizing" />
      </WeekStepper>,
    )
    fireEvent.wheel(container.firstElementChild!, { deltaY: 100 })
    expect(onShift).not.toHaveBeenCalled()
  })
})
