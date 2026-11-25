import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MonthPager } from './MonthPager'

const NOV = { year: 2026, monthIndex: 10 }
const DEC = { year: 2026, monthIndex: 11 }
const OCT = { year: 2026, monthIndex: 9 }

type Fake = { onfinish: (() => void) | null; cancel: ReturnType<typeof vi.fn>; keyframes: Keyframe[]; options: KeyframeAnimationOptions }
let animations: Fake[] = []

beforeEach(() => {
  animations = []
  Element.prototype.animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const fake: Fake = { onfinish: null, cancel: vi.fn(), keyframes, options }
    animations.push(fake)
    return fake as unknown as Animation
  }) as unknown as typeof Element.prototype.animate
})

afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate
  delete document.documentElement.dataset.motion
})

const renderMonth = (m: { year: number; monthIndex: number }, isLive: boolean): ReactNode => (
  <div data-testid={isLive ? 'live-month' : 'old-month'} role={isLive ? 'grid' : undefined}>{`m${m.monthIndex}`}</div>
)

function mount(month = NOV, enabled = true) {
  const onShift = vi.fn()
  const ui = (m: typeof NOV, on = enabled) => (
    <MonthPager month={m} enabled={on} onShift={onShift} renderMonth={renderMonth} overlay={<div data-testid="overlay" />} />
  )
  const view = render(ui(month))
  return { onShift, view, rerender: (m: typeof NOV, on = enabled) => view.rerender(ui(m, on)), pager: view.container.querySelector('.month-pager') as HTMLElement }
}

const finish = () => act(() => animations.at(-1)?.onfinish?.())

describe('MonthPager', () => {
  it('shows one month and the annotation layer when settled', () => {
    mount()
    expect(screen.getAllByTestId('live-month')).toHaveLength(1)
    expect(screen.queryByTestId('old-month')).toBeNull()
    expect(screen.getByTestId('overlay')).toBeInTheDocument()
  })

  it('keeps the outgoing month while stepping down and drops the annotation layer meanwhile', () => {
    const { rerender } = mount()
    rerender(DEC)
    expect(screen.getByTestId('live-month')).toHaveTextContent('m11')
    expect(screen.getByTestId('old-month')).toHaveTextContent('m10')
    expect(screen.queryByTestId('overlay')).toBeNull()
    expect(animations).toHaveLength(1)
    expect(animations[0].keyframes).toEqual([{ transform: 'translateY(0)' }, { transform: 'translateY(-50%)' }])
  })

  it('animates the other way when stepping up', () => {
    const { rerender } = mount()
    rerender(OCT)
    expect(animations[0].keyframes).toEqual([{ transform: 'translateY(-50%)' }, { transform: 'translateY(0)' }])
  })

  it('marks the outgoing month as hidden and inert so nothing in it can be reached', () => {
    const { rerender } = mount()
    rerender(DEC)
    const old = screen.getByTestId('old-month').parentElement as HTMLElement
    expect(old).toHaveAttribute('aria-hidden', 'true')
    expect(old).toHaveAttribute('inert')
  })

  it('settles when the animation ends: one month and the layer again, never more than 2 mounted', () => {
    const { rerender } = mount()
    rerender(DEC)
    expect(document.querySelectorAll('[data-testid$="-month"]').length).toBeLessThanOrEqual(3)
    finish()
    expect(screen.queryByTestId('old-month')).toBeNull()
    expect(screen.getByTestId('overlay')).toBeInTheDocument()
    expect(animations[0].cancel).toHaveBeenCalled()
  })

  it('skips the animation under reduced motion (in-app switch off)', () => {
    document.documentElement.dataset.motion = 'off'
    const { rerender } = mount()
    rerender(DEC)
    expect(animations).toHaveLength(0)
    expect(screen.queryByTestId('old-month')).toBeNull()
    expect(screen.getByTestId('overlay')).toBeInTheDocument()
  })

  it('restarts from the latest month when a new step arrives mid-animation', () => {
    const { rerender } = mount()
    rerender(DEC)
    rerender({ year: 2027, monthIndex: 0 })
    expect(screen.getByTestId('live-month')).toHaveTextContent('m0')
    expect(screen.getByTestId('old-month')).toHaveTextContent('m11')
    expect(animations[0].cancel).toHaveBeenCalled()
    expect(animations).toHaveLength(2)
  })

  it('steps one month per wheel gesture when enabled', () => {
    const { onShift, pager } = mount()
    const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    pager.dispatchEvent(e)
    expect(onShift).toHaveBeenCalledWith(1)
    expect(e.defaultPrevented).toBe(true)
  })

  it('steps when the wheel starts over the annotation layer (a read-only post-it lets it through)', () => {
    const { onShift } = mount()
    fireEvent.wheel(screen.getByTestId('overlay'), { deltaY: 100 })
    expect(onShift).toHaveBeenCalledWith(1)
  })

  it('does nothing, and does not prevent default, when disabled', () => {
    const { onShift, pager } = mount(NOV, false)
    const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    pager.dispatchEvent(e)
    expect(onShift).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
  })

  it('announces the new month politely, not the first one', () => {
    const { rerender } = mount()
    const status = screen.getByRole('status', { name: 'Mes mostrado' })
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('')
    rerender(DEC)
    expect(status).toHaveTextContent('Diciembre de 2026')
  })
})
