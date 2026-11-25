import { vi } from 'vitest'
import { burstEmbers, spawnParticle } from './embers'

const origin = { left: 100, top: 100, width: 80, height: 20, right: 180, bottom: 120 } as DOMRect

const mockMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

test('does nothing under prefers-reduced-motion', () => {
  mockMotion(true)
  burstEmbers(origin)
  expect(document.querySelectorAll('.ember')).toHaveLength(0)
})

test('adds 14 embers and removes them once the last one has faded (1.3 s + 150 ms jitter)', () => {
  mockMotion(false)
  burstEmbers(origin)
  expect(document.querySelectorAll('.ember')).toHaveLength(14)
  vi.advanceTimersByTime(1450)
  expect(document.querySelectorAll('.ember')).toHaveLength(0)
})

test('spawnParticle places an aria-hidden speck inside the host with its motion and timing', () => {
  const host = document.createElement('div')
  const speck = spawnParticle(host, { className: 'ash', x: 5, y: 7, dx: 3, dy: 9, durationMs: 400, delayMs: 20 })
  expect(host.contains(speck)).toBe(true)
  expect(speck).toHaveClass('ash')
  expect(speck).toHaveAttribute('aria-hidden', 'true')
  expect(speck.style.left).toBe('5px')
  expect(speck.style.top).toBe('7px')
  expect(speck.style.getPropertyValue('--dx')).toBe('3px')
  expect(speck.style.getPropertyValue('--dy')).toBe('9px')
  expect(speck.style.animationDuration).toBe('400ms')
  expect(speck.style.animationDelay).toBe('20ms')
})
