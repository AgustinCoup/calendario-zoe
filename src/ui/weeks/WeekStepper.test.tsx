import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { WHEEL_QUIET_MS } from '../useStepScroll'
import { WeekStepper, WEEK_STEP_MS } from './WeekStepper'

type Fake = { onfinish: (() => void) | null; cancel: ReturnType<typeof vi.fn>; keyframes: Keyframe[]; options: KeyframeAnimationOptions; playState: string }
let animations: Fake[] = []
beforeEach(() => {
  animations = []
  Element.prototype.animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const fake: Fake = { onfinish: null, cancel: vi.fn(), keyframes, options, playState: 'running' }
    animations.push(fake)
    return fake as unknown as Animation
  }) as unknown as typeof Element.prototype.animate
})
afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate
  delete document.documentElement.dataset.motion
})

const NOV30 = '2026-11-30'
const DEC7 = '2026-12-07'
const NOV23 = '2026-11-23'

/** A pane: its first week, whether it is live, and the week whose layout it keeps. */
const pane = (first: string, isLive: boolean, layoutWeek: string): ReactNode => (
  <div data-testid={isLive ? 'live-weeks' : 'picture-weeks'} data-layout={layoutWeek}>
    {first}
    <div className="day-timeline"><span data-testid={isLive ? 'deep' : undefined} /></div>
  </div>
)

function mount(week = NOV30, enabled = true, inner?: ReactNode) {
  const onShift = vi.fn()
  const ui = (w: string) => (
    <WeekStepper firstWeek={w} enabled={enabled} onShift={onShift} renderWeeks={(first, isLive, layoutWeek) => (
      <>
        {pane(first, isLive, layoutWeek)}
        {isLive && inner}
      </>
    )} />
  )
  const view = render(ui(week))
  return { onShift, view, rerender: (w: string) => view.rerender(ui(w)), wrap: view.container.querySelector('.weeks-wrap') as HTMLElement }
}

const finish = () => act(() => animations.at(-1)?.onfinish?.())
const panes = () => document.querySelectorAll('.weeks-wrap .pager-pane')

describe('WeekStepper', () => {
  it('settled, one pane holds the live weeks, laid out by themselves', () => {
    mount()
    expect(panes()).toHaveLength(1)
    expect(screen.getByTestId('live-weeks')).toHaveTextContent(NOV30)
    expect(screen.getByTestId('live-weeks')).toHaveAttribute('data-layout', NOV30)
  })

  it('a step forward keeps the outgoing rows next to the incoming ones and slides the track by one pane', () => {
    const { rerender } = mount()
    rerender(DEC7)
    expect(panes()).toHaveLength(2)
    expect(screen.getByTestId('live-weeks')).toHaveTextContent(DEC7)
    const picture = screen.getByTestId('picture-weeks')
    expect(picture).toHaveTextContent(NOV30)
    expect(picture.parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(picture.parentElement).toHaveAttribute('inert')
    expect(animations).toHaveLength(1)
    expect(animations[0].keyframes).toEqual([{ transform: 'translateY(0)' }, { transform: 'translateY(-50%)' }])
    expect(animations[0].options.duration).toBe(WEEK_STEP_MS)
  })

  it('during the slide both panes keep the layout of the settled weeks; it is recomputed once the step settles', () => {
    const { rerender } = mount()
    rerender(DEC7)
    expect(screen.getByTestId('live-weeks')).toHaveAttribute('data-layout', NOV30)
    expect(screen.getByTestId('picture-weeks')).toHaveAttribute('data-layout', NOV30)
    finish()
    expect(panes()).toHaveLength(1)
    expect(screen.queryByTestId('picture-weeks')).toBeNull()
    expect(screen.getByTestId('live-weeks')).toHaveAttribute('data-layout', DEC7)
    expect(animations[0].cancel).toHaveBeenCalled()
  })

  it('a step back slides the other way, the incoming rows above', () => {
    const { rerender } = mount()
    rerender(NOV23)
    expect(animations[0].keyframes).toEqual([{ transform: 'translateY(-50%)' }, { transform: 'translateY(0)' }])
    expect(screen.getByTestId('picture-weeks')).toHaveTextContent(NOV30)
  })

  it('with animations off the step is instant: one pane, no animation, and the wheel still steps', () => {
    document.documentElement.dataset.motion = 'off'
    const { rerender, onShift, wrap } = mount()
    rerender(DEC7)
    expect(animations).toHaveLength(0)
    expect(panes()).toHaveLength(1)
    expect(screen.getByTestId('live-weeks')).toHaveAttribute('data-layout', DEC7)
    fireEvent.wheel(wrap, { deltaY: 100 })
    expect(onShift).toHaveBeenCalledWith(1)
  })

  it('does not animate when only the number of rows changes (same first week)', () => {
    const { rerender } = mount()
    rerender(NOV30)
    expect(animations).toHaveLength(0)
    expect(panes()).toHaveLength(1)
  })

  it('leaves the wheel alone while disabled', () => {
    const { onShift, wrap } = mount(NOV30, false)
    fireEvent.wheel(wrap, { deltaY: 100 })
    expect(onShift).not.toHaveBeenCalled()
  })

  it('steps once for a long inertial gesture started over a day timeline', () => {
    const { onShift } = mount()
    for (let i = 0; i < 25; i++) fireEvent.wheel(screen.getByTestId('deep'), { deltaY: 20 })
    expect(onShift).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('the wheel over a day timeline steps a week even with Shift: no timeline scrolls (spec §6.1)', () => {
    const { onShift, view } = mount()
    const timeline = view.container.querySelector<HTMLElement>('.day-timeline')!
    fireEvent.wheel(screen.getByTestId('deep'), { deltaY: 100, shiftKey: true })
    expect(timeline.scrollTop).toBe(0)
    expect(onShift).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('leaves the wheel to a block that is being resized', () => {
    const { onShift, wrap } = mount(NOV30, true, <div className="task resizing" />)
    fireEvent.wheel(wrap, { deltaY: 100 })
    expect(onShift).not.toHaveBeenCalled()
  })
})

describe('WeekStepper trackpad follow', () => {
  let restoreHeight: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get(this: Element) { return this.classList.contains('weeks-wrap') ? 400 : 0 },
    })
    restoreHeight = () => Object.defineProperty(Element.prototype, 'clientHeight', original)
  })
  afterEach(() => {
    restoreHeight()
    vi.useRealTimers()
  })

  const swipe = (wrap: HTMLElement, deltas: number[]) => {
    for (const deltaY of deltas) {
      act(() => { wrap.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })) })
      act(() => vi.advanceTimersByTime(16))
    }
  }

  it('reveals the next week as a picture laid out like the settled one, and steps once past a quarter', () => {
    const { wrap, onShift, rerender } = mount()
    swipe(wrap, Array(20).fill(5.5)) // 110 px >= 0.25 x 400
    expect(screen.getByTestId('picture-weeks')).toHaveTextContent(DEC7)
    expect(screen.getByTestId('picture-weeks')).toHaveAttribute('data-layout', NOV30)
    expect(onShift).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(WHEEL_QUIET_MS))
    expect(onShift).toHaveBeenCalledExactlyOnceWith(1)
    rerender(DEC7)
    expect(animations.at(-1)!.keyframes[0]).toEqual({ transform: 'translateY(calc(0% - 110px))' })
    expect(animations.at(-1)!.options.duration).toBe(WEEK_STEP_MS)
  })

  it('a block being resized takes the wheel: nothing follows', () => {
    const { wrap, onShift } = mount(NOV30, true, <div className="task resizing" />)
    swipe(wrap, Array(20).fill(5.5))
    act(() => vi.advanceTimersByTime(WHEEL_QUIET_MS))
    expect(panes()).toHaveLength(1)
    expect(onShift).not.toHaveBeenCalled()
  })
})
