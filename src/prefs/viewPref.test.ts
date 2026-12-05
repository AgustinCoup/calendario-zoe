import { describe, expect, it } from 'vitest'
import { fakeStorage } from '../test-utils/fakeStorage'
import { MOTION_PREFS_KEY, loadMotionPref, saveMotionPref } from './motion'
import { loadTimelineFit, loadTimelineRange, loadViewPref, saveTimelineFit, saveTimelineRange, saveViewPref } from './viewPref'

describe('view prefs', () => {
  it('default to the month view and the 06:00-24:00 timeline', () => {
    const storage = fakeStorage()
    expect(loadViewPref(storage)).toBe('month')
    expect(loadTimelineRange(storage)).toBe('day')
  })

  it.each(['month', 'weeks1', 'weeks2', 'weeks3'] as const)('round-trips the view %s', (view) => {
    const storage = fakeStorage()
    saveViewPref(view, storage)
    expect(loadViewPref(storage)).toBe(view)
  })

  it.each(['day', 'full', 'work'] as const)('round-trips the timeline range %s', (range) => {
    const storage = fakeStorage()
    saveTimelineRange(range, storage)
    expect(loadTimelineRange(storage)).toBe(range)
  })

  it('the hour range is Fixed by default and round-trips Fit, under the key timelineFit', () => {
    const storage = fakeStorage()
    expect(loadTimelineFit(storage)).toBe('fixed')
    saveTimelineFit('fit', storage)
    expect(loadTimelineFit(storage)).toBe('fit')
    expect(JSON.parse(storage.getItem(MOTION_PREFS_KEY) as string)).toMatchObject({ timelineFit: 'fit' })
    saveTimelineFit('fixed', storage)
    expect(loadTimelineFit(storage)).toBe('fixed')
  })

  it('an old document without the new keys still reads (06-24, Fixed)', () => {
    const storage = fakeStorage()
    storage.setItem(MOTION_PREFS_KEY, '{"version":1,"view":"weeks2","timelineRange":"full"}')
    expect(loadTimelineRange(storage)).toBe('full')
    expect(loadTimelineFit(storage)).toBe('fixed')
  })

  it('keeps the other fields of the same document when one is saved', () => {
    const storage = fakeStorage()
    saveMotionPref('off', storage)
    saveViewPref('weeks2', storage)
    saveTimelineRange('full', storage)
    expect(loadMotionPref(storage)).toBe('off')
    expect(loadViewPref(storage)).toBe('weeks2')
    saveMotionPref('on', storage)
    expect(loadViewPref(storage)).toBe('weeks2')
    expect(loadTimelineRange(storage)).toBe('full')
  })

  it('keeps unknown fields it does not own', () => {
    const storage = fakeStorage()
    storage.setItem(MOTION_PREFS_KEY, '{"version":1,"motion":"on","future":7}')
    saveViewPref('weeks1', storage)
    expect(JSON.parse(storage.getItem(MOTION_PREFS_KEY) as string)).toMatchObject({ motion: 'on', future: 7, view: 'weeks1' })
  })

  it.each([
    ['broken JSON', '{nope'],
    ['a wrong version', '{"version":2,"view":"weeks3"}'],
    ['an unknown view', '{"version":1,"view":"year","timelineRange":"night","timelineFit":"auto"}'],
    ['a non-object', '"weeks3"'],
  ])('fall back to the defaults on %s, without throwing', (_n, raw) => {
    const storage = fakeStorage()
    storage.setItem(MOTION_PREFS_KEY, raw)
    expect(loadViewPref(storage)).toBe('month')
    expect(loadTimelineRange(storage)).toBe('day')
    expect(loadTimelineFit(storage)).toBe('fixed')
  })

  it('never throw when the storage is blocked or full', () => {
    const blocked = fakeStorage({
      getItem: () => { throw new DOMException('x', 'SecurityError') },
      setItem: () => { throw new DOMException('x', 'QuotaExceededError') },
    })
    expect(loadViewPref(blocked)).toBe('month')
    expect(() => saveViewPref('weeks1', blocked)).not.toThrow()
    expect(() => saveTimelineRange('full', blocked)).not.toThrow()
    expect(loadTimelineFit(blocked)).toBe('fixed')
    expect(() => saveTimelineFit('fit', blocked)).not.toThrow()
  })
})
