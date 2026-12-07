import { vi } from 'vitest'
import { applyMotionPref } from '../prefs/motion'
import { endViewTransition, withViewTransition } from './viewTransition'

interface FakeTransition {
  callback: () => void
  skipTransition: ReturnType<typeof vi.fn>
  finish: () => void
  ready: Promise<void>
  finished: Promise<void>
}

let transitions: FakeTransition[]

function installApi() {
  transitions = []
  document.startViewTransition = vi.fn((callback: () => void) => {
    let finish!: () => void
    const finished = new Promise<void>((resolve) => (finish = resolve))
    const transition = { callback, skipTransition: vi.fn(), finish, ready: Promise.resolve(), finished }
    transitions.push(transition)
    return transition
  }) as unknown as typeof document.startViewTransition
}

beforeEach(() => {
  applyMotionPref('on')
  Element.prototype.animate = vi.fn() as unknown as typeof Element.prototype.animate
})

afterEach(() => {
  endViewTransition()
  // @ts-expect-error the test removes what it installed
  delete document.startViewTransition
  delete document.documentElement.dataset.motion
  delete document.documentElement.dataset.vt
  document.body.innerHTML = ''
})

describe('withViewTransition', () => {
  it('without the API it calls update directly, exactly once', () => {
    const update = vi.fn()
    withViewTransition(update)
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('with the API it hands the update to the browser and calls it exactly once', () => {
    installApi()
    const update = vi.fn()
    withViewTransition(update)
    expect(document.startViewTransition).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
    transitions[0].callback()
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('never uses the API with animations off: update runs at once', () => {
    installApi()
    applyMotionPref('off')
    const update = vi.fn()
    withViewTransition(update)
    expect(document.startViewTransition).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('a view switch while a carousel step slides is instant', () => {
    installApi()
    document.body.innerHTML = '<div class="pager-track" data-stepping="true"></div>'
    const update = vi.fn()
    withViewTransition(update)
    expect(document.startViewTransition).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('names the kind on <html> while it runs and clears it when it finishes', async () => {
    installApi()
    withViewTransition(vi.fn(), 'theme')
    expect(document.documentElement.dataset.vt).toBe('theme')
    transitions[0].finish()
    await transitions[0].finished
    await Promise.resolve()
    expect(document.documentElement.dataset.vt).toBeUndefined()
  })

  it('a second switch while one runs applies the first update once, skips it, and applies its own once', () => {
    installApi()
    const first = vi.fn()
    const second = vi.fn()
    withViewTransition(first)
    withViewTransition(second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(transitions[0].skipTransition).toHaveBeenCalledTimes(1)
    transitions[0].callback() // the browser calling it late changes nothing
    expect(first).toHaveBeenCalledTimes(1)
    transitions[1].callback()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('a second switch that must be instant still ends the running one', () => {
    installApi()
    const first = vi.fn()
    const second = vi.fn()
    withViewTransition(first)
    applyMotionPref('off')
    withViewTransition(second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    expect(transitions[0].skipTransition).toHaveBeenCalled()
    expect(document.documentElement.dataset.vt).toBeUndefined()
  })

  it('cancelling (unmount) skips the transition without losing its update', () => {
    installApi()
    const update = vi.fn()
    withViewTransition(update)
    endViewTransition()
    expect(update).toHaveBeenCalledTimes(1)
    expect(transitions[0].skipTransition).toHaveBeenCalledTimes(1)
  })
})
