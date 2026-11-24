import { vi } from 'vitest'
import { burstEmbers } from './embers'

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

test('adds 14 embers and removes them after about 1.3 s', () => {
  mockMotion(false)
  burstEmbers(origin)
  expect(document.querySelectorAll('.ember')).toHaveLength(14)
  vi.advanceTimersByTime(1400)
  expect(document.querySelectorAll('.ember')).toHaveLength(0)
})
