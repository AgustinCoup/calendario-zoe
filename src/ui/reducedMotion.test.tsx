import { renderHook } from '@testing-library/react'
import { animate } from 'motion/mini'
import { vi } from 'vitest'
import { burstEmbers } from './embers'
import { applyMotionPref, prefersReducedMotion } from '../prefs/motion'
import { useGrowFrom } from './useGrowFrom'

vi.mock('motion/mini', () => ({ animate: vi.fn(() => ({ stop: vi.fn(), then: vi.fn() })) }))

const setReducedMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce'), media: query }))

const origin = { left: 10, top: 10, width: 50, height: 20, right: 60, bottom: 30 } as DOMRect

function mountGrow() {
  const panel = document.createElement('div')
  const content = document.createElement('div')
  panel.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400 }) as DOMRect
  return renderHook(() => useGrowFrom({ current: panel }, { current: content }, origin))
}

afterEach(() => {
  delete document.documentElement.dataset.motion
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

describe('prefers-reduced-motion', () => {
  it('is read at call time, not cached', () => {
    setReducedMotion(false)
    expect(prefersReducedMotion()).toBe(false)
    setReducedMotion(true)
    expect(prefersReducedMotion()).toBe(true)
  })

  it('creates no embers when reduced, and creates them again when it is switched off', () => {
    setReducedMotion(true)
    burstEmbers(origin)
    expect(document.querySelectorAll('.ember')).toHaveLength(0)
    setReducedMotion(false)
    burstEmbers(origin)
    expect(document.querySelectorAll('.ember').length).toBeGreaterThan(0)
  })

  it('the day panel only fades: no clip-path size animation', () => {
    setReducedMotion(true)
    const { result } = mountGrow()
    expect(result.current).toBe('fade')
    const animatedProps = vi.mocked(animate).mock.calls.map(([, props]) => Object.keys(props as object))
    expect(animatedProps.flat()).not.toContain('clipPath')
  })

  it('the day panel grows with a clip-path when motion is allowed', () => {
    setReducedMotion(false)
    const { result } = mountGrow()
    expect(result.current).toBe('grow')
    const animatedProps = vi.mocked(animate).mock.calls.map(([, props]) => Object.keys(props as object))
    expect(animatedProps.flat()).toContain('clipPath')
  })

  it('clears the leftover inline clip-path on the frame after the reveal completes (it would cut the shadow)', () => {
    setReducedMotion(false)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const panel = document.createElement('div')
    panel.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400 }) as DOMRect
    renderHook(() => useGrowFrom({ current: panel }, { current: document.createElement('div') }, origin))
    const revealAt = vi.mocked(animate).mock.calls.findIndex(([, props]) => 'clipPath' in (props as object))
    const reveal = vi.mocked(animate).mock.results[revealAt].value as { then: ReturnType<typeof vi.fn> }
    panel.style.clipPath = 'inset(0px)' // what Motion commits at the end of the animation
    reveal.then.mock.calls[0][0]() // the reveal finished
    frames.forEach((run) => run(0))
    expect(panel.style.clipPath).toBe('')
  })

  it('with the switch on, embers and the day-panel grow run even though the system asks to reduce', () => {
    setReducedMotion(true)
    applyMotionPref('on')
    burstEmbers(origin)
    expect(document.querySelectorAll('.ember').length).toBeGreaterThan(0)
    expect(mountGrow().result.current).toBe('grow')
  })

  it('with the switch off, there are no embers and the day panel only fades even though the system allows motion', () => {
    setReducedMotion(false)
    applyMotionPref('off')
    burstEmbers(origin)
    expect(document.querySelectorAll('.ember')).toHaveLength(0)
    expect(mountGrow().result.current).toBe('fade')
  })
})
