import { renderHook } from '@testing-library/react'
import { animate } from 'motion'
import { vi } from 'vitest'
import { burstEmbers } from './embers'
import { prefersReducedMotion, useGrowFrom } from './useGrowFrom'

vi.mock('motion', () => ({ animate: vi.fn(() => ({ stop: vi.fn(), then: vi.fn() })) }))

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
})
