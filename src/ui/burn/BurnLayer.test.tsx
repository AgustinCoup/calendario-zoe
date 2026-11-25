import { act, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { applyMotionPref } from '../../prefs/motion'
import { BurnLayer } from './BurnLayer'
import { ASH_MS, BURN_MS, MAX_BURN_GHOSTS, MAX_PARTICLES } from './burnTimeline'
import { useBurnQueue } from './useBurnQueue'

const RECT = { left: 40, top: 60, width: 120, height: 30, right: 160, bottom: 90, x: 40, y: 60 } as DOMRect
const SNAP = { title: 'Llamar', color: 'rgb(53, 98, 154)', textColor: 'rgb(255, 255, 255)' }

let api: ReturnType<typeof useBurnQueue>
function Harness() {
  api = useBurnQueue()
  return <BurnLayer ghosts={api.ghosts} announcement={api.announcement} onDone={api.finishBurn} />
}

const ghosts = () => [...document.querySelectorAll<HTMLElement>('[data-testid="burn-ghost"]')]
const particles = () => document.querySelectorAll('.ash').length
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.motion
})

test('mounts a ghost on the old rect: a portal child of body, aria-hidden, never catching the pointer', () => {
  render(<Harness />)
  act(() => api.startBurn(RECT, SNAP))
  const [ghost] = ghosts()
  expect(ghost.parentElement).toBe(document.body)
  expect(ghost).toHaveAttribute('aria-hidden', 'true')
  expect(ghost.style).toMatchObject({ position: 'fixed', left: '40px', top: '60px', width: '120px', height: '30px', pointerEvents: 'none' })
  expect(ghost).toHaveTextContent('Llamar')
  expect(ghost.querySelector<HTMLElement>('.burn-body')!.style).toMatchObject({ background: SNAP.color, color: SNAP.textColor })
})

test('is removed once the burn and the ash are over, not before', () => {
  render(<Harness />)
  act(() => api.startBurn(RECT, SNAP))
  advance(BURN_MS + ASH_MS - 1)
  expect(ghosts()).toHaveLength(1)
  advance(1)
  expect(ghosts()).toHaveLength(0)
})

test('with reduced motion or the switch off no ghost is mounted at all', () => {
  applyMotionPref('off')
  render(<Harness />)
  act(() => api.startBurn(RECT, SNAP))
  expect(ghosts()).toHaveLength(0)
})

test('ash appears after the burn and never exceeds 60 particles, even with six ghosts', () => {
  render(<Harness />)
  act(() => {
    for (let i = 0; i < MAX_BURN_GHOSTS + 3; i++) api.startBurn(RECT, SNAP)
  })
  expect(ghosts()).toHaveLength(MAX_BURN_GHOSTS)
  expect(particles()).toBe(0)
  advance(BURN_MS)
  expect(particles()).toBeGreaterThan(0)
  expect(particles()).toBeLessThanOrEqual(MAX_PARTICLES)
})

test('unmounting mid-animation leaves no ghost, particle, timer or running animation', () => {
  const cancel = vi.fn()
  vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ cancel }) as unknown as Animation)
  const view = render(<Harness />)
  act(() => api.startBurn(RECT, SNAP))
  advance(BURN_MS + 10)
  expect(particles()).toBeGreaterThan(0)
  view.unmount()
  expect(ghosts()).toHaveLength(0)
  expect(particles()).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
  expect(cancel).toHaveBeenCalled()
})

test('announces politely, and the same text again is announced again', () => {
  render(<Harness />)
  const region = screen.getByRole('status')
  expect(region).toHaveAttribute('aria-live', 'polite')
  act(() => api.announce('Tarea eliminada'))
  expect(region).toHaveTextContent('Tarea eliminada')
  const first = region.firstElementChild
  act(() => api.announce('Tarea eliminada'))
  expect(region.firstElementChild).not.toBe(first)
})
