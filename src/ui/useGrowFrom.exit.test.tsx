import { renderHook } from '@testing-library/react'
import { animate } from 'motion/mini'
import { vi } from 'vitest'
import { applyMotionPref } from '../prefs/motion'
import { useGrowFrom } from './useGrowFrom'
import { EXIT_MS } from './viewMotion'

const stop = vi.fn()
vi.mock('motion/mini', () => ({ animate: vi.fn(() => ({ stop, then: vi.fn() })) }))

const origin = { left: 10, top: 10, width: 50, height: 20, right: 60, bottom: 30 } as DOMRect

function mount(isClosing: boolean) {
  const panel = document.createElement('div')
  const content = document.createElement('div')
  panel.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400 }) as DOMRect
  const panelRef = { current: panel }
  const contentRef = { current: content }
  return renderHook(({ closing }) => useGrowFrom(panelRef, contentRef, origin, closing), { initialProps: { closing: isClosing } })
}
const calls = () => vi.mocked(animate).mock.calls.map(([, props, options]) => ({ props: props as Record<string, unknown[]>, options }))

beforeEach(() => applyMotionPref('on'))
afterEach(() => {
  delete document.documentElement.dataset.motion
  vi.clearAllMocks()
})

describe('the exit of the day panel (reverse of useGrowFrom)', () => {
  it('plays nothing while the panel is open', () => {
    mount(false)
    expect(calls().filter((c) => c.options?.duration === EXIT_MS / 1000)).toHaveLength(0)
  })

  it('shrinks back to the origin and fades out, the opening reversed, lasting EXIT_MS', () => {
    const { rerender } = mount(false)
    const opening = calls().find((c) => 'clipPath' in c.props)!.props.clipPath as string[]
    vi.clearAllMocks()
    rerender({ closing: true })
    const exit = calls()
    expect(exit).toHaveLength(2)
    expect(exit[0].props.clipPath).toEqual([...opening].reverse())
    expect(exit[0].options?.duration).toBe(EXIT_MS / 1000)
    expect(exit[1].props.opacity).toEqual([1, 0])
  })

  it('stops the opening still in flight when the exit starts, and the exit when the layer is replaced', () => {
    const { rerender } = mount(false)
    stop.mockClear()
    rerender({ closing: true })
    expect(stop).toHaveBeenCalledTimes(2) // the opening reveal and its content fade
    stop.mockClear()
    rerender({ closing: false })
    expect(stop).toHaveBeenCalledTimes(2) // the exit's two animations
  })

  it('under reduced motion it only fades out: no clip-path', () => {
    applyMotionPref('off')
    const { rerender } = mount(false)
    vi.clearAllMocks()
    rerender({ closing: true })
    const exit = calls()
    expect(exit).toHaveLength(1)
    expect(Object.keys(exit[0].props)).toEqual(['opacity'])
  })
})
