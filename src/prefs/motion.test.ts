import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeStorage } from '../test-utils/fakeStorage'
import {
  MOTION_PREFS_KEY, applyMotionPref, initMotionPref, loadMotionPref, nextMotionPref, prefersReducedMotion, saveMotionPref,
} from './motion'

const stubMedia = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce'), media: query }))

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.motion
})

describe('loadMotionPref', () => {
  it('uses the system when nothing is saved', () => expect(loadMotionPref(fakeStorage())).toBe('system'))

  it.each(['system', 'on', 'off'] as const)('round-trips %s', (pref) => {
    const storage = fakeStorage()
    saveMotionPref(pref, storage)
    expect(storage.getItem(MOTION_PREFS_KEY)).toContain(pref)
    expect(loadMotionPref(storage)).toBe(pref)
  })

  it.each([
    ['broken JSON', '{nope'],
    ['an unknown value', '{"version":1,"motion":"turbo"}'],
    ['a wrong version', '{"version":2,"motion":"on"}'],
    ['a missing field', '{"version":1}'],
    ['a non-object', '"on"'],
  ])('falls back to the system on %s, without throwing', (_name, raw) => {
    const storage = fakeStorage()
    storage.setItem(MOTION_PREFS_KEY, raw)
    expect(loadMotionPref(storage)).toBe('system')
  })

  it('falls back to the system when storage is unavailable', () => {
    const storage = fakeStorage({ getItem: () => { throw new DOMException('blocked', 'SecurityError') } })
    expect(loadMotionPref(storage)).toBe('system')
  })

  it('never throws when saving to unavailable or full storage', () => {
    const storage = fakeStorage({ setItem: () => { throw new DOMException('full', 'QuotaExceededError') } })
    expect(() => saveMotionPref('on', storage)).not.toThrow()
  })
})

describe('nextMotionPref', () => {
  it('cycles system -> on -> off -> system', () => {
    expect(nextMotionPref('system')).toBe('on')
    expect(nextMotionPref('on')).toBe('off')
    expect(nextMotionPref('off')).toBe('system')
  })
})

describe('prefersReducedMotion', () => {
  it('follows the media query in system mode (and with no attribute at all)', () => {
    stubMedia(true)
    expect(prefersReducedMotion()).toBe(true)
    applyMotionPref('system')
    expect(prefersReducedMotion()).toBe(true)
    stubMedia(false)
    expect(prefersReducedMotion()).toBe(false)
  })

  it('"on" never reduces, even when the system asks for it', () => {
    stubMedia(true)
    applyMotionPref('on')
    expect(prefersReducedMotion()).toBe(false)
  })

  it('"off" always reduces, even when the system allows motion', () => {
    stubMedia(false)
    applyMotionPref('off')
    expect(prefersReducedMotion()).toBe(true)
  })

  it('is read at call time and tolerates a missing matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(prefersReducedMotion()).toBe(false)
  })
})

describe('applyMotionPref / initMotionPref', () => {
  it('mirrors the choice on <html data-motion>', () => {
    for (const pref of ['on', 'off', 'system'] as const) {
      applyMotionPref(pref)
      expect(document.documentElement.dataset.motion).toBe(pref)
    }
  })

  it('applies the saved choice at start-up and returns it', () => {
    const storage = fakeStorage()
    saveMotionPref('off', storage)
    expect(initMotionPref(storage)).toBe('off')
    expect(document.documentElement.dataset.motion).toBe('off')
  })
})
