import { renderHook } from '@testing-library/react'
import { animate } from 'motion/mini'
import { vi } from 'vitest'
import { burstEmbers } from './embers'
import { applyMotionPref, prefersReducedMotion } from '../prefs/motion'
import { useGrowFrom } from './useGrowFrom'
import { readStyle } from '../test-utils/cssSource'
import { LAYOUT_EASE, LAYOUT_MS } from './layoutMotion'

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

describe('layout changes (spec tanda 3 §9.2): week tracks, elastic hours and notes', () => {
  const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
  const weeks = strip(readStyle('weeks.css'))
  const base = strip(readStyle('base.css'))
  const motion = strip(readStyle('motion.css'))
  /** The declarations of the first rule whose selector list is exactly `selector` (no regex built from it). */
  const rule = (css: string, selector: string) =>
    css
      .split('}')
      .map((chunk) => chunk.split('{'))
      .find(([selectors]) => selectors.trim() === selector)?.[1] ?? ''
  /** Every `property` is in the rule's `transition` with the layout timing. */
  const transitions = (declarations: string, ...properties: string[]) => {
    const transition = declarations.split(';').find((d) => d.trim().startsWith('transition:')) ?? ''
    for (const property of properties) expect(transition).toContain(`${property} var(--layout-ms) var(--layout-ease)`)
  }

  it('one duration and one curve for every layout change, the very ones the script slides use (useFlip)', () => {
    const root = rule(base, ':root')
    expect(root).toContain(`--layout-ms: ${LAYOUT_MS}ms`)
    expect(root).toContain(`--layout-ease: ${LAYOUT_EASE}`)
  })

  it('the week grid animates its rows and columns', () => {
    transitions(rule(weeks, '.weeks-grid'), 'grid-template-rows', 'grid-template-columns')
  })

  it('timed blocks follow the elastic hours: top and height (and their overlap columns) animate; hour lines and labels too', () => {
    transitions(rule(weeks, '.day-timeline .task.timed'), 'top', 'height', 'left', 'width')
    transitions(rule(weeks, '.hour-line, .hour-tick'), 'top')
    transitions(rule(weeks, '.allday-strip'), 'height')
  })

  it('a block being stretched follows the pointer at once: its height never lags', () => {
    const resizing = rule(weeks, '.day-timeline .task.timed.resizing')
    expect(resizing).toMatch(/transition-property:[^;]*\btop\b/)
    expect(resizing).not.toMatch(/transition-property:[^;]*\bheight\b/)
  })

  it('the notes over the rows follow the same tracks with the same timing', () => {
    transitions(rule(weeks, '.week-bands'), 'grid-template-rows')
    transitions(rule(weeks, '.week-band'), 'clip-path')
    transitions(rule(weeks, '.week-band-layer'), 'transform', 'top')
  })

  it('a week row first drawn with its measured scale places its hours and blocks at once (no glide from linear)', () => {
    expect(rule(weeks, '.weeks-grid [data-entering] *')).toMatch(/transition:\s*none\s*!important/)
  })

  it('nothing transitions while a carousel step or a trackpad gesture holds two pages (it would fight the slide)', () => {
    expect(rule(base, '.pager-track[data-stepping="true"] *')).toMatch(/transition:\s*none\s*!important/)
  })

  it('motion.css removes all of them, for the switch and for the system setting: it applies to every element', () => {
    expect(motion).toMatch(/:root\[data-motion="off"\] \*,[^{]*\{\s*transition: none !important;/)
    expect(motion).toMatch(/:root:not\(\[data-motion="on"\]\) \*,[^{]*\{\s*transition: none !important;/)
  })
})

