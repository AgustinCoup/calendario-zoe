import { DENSE_GAP_MS, TRACKPAD_MAX_DELTA_PX, isTrackpadWheel } from './wheelKind'

const LINE_MODE = 1
const wheel = (deltaY: number, timeStamp: number, deltaMode = 0) => ({ deltaY, deltaMode, timeStamp }) as WheelEvent

/** A burst of wheel events `gapMs` apart, each judged with the one before it. */
const kinds = (deltas: number[], gapMs: number, deltaMode = 0) =>
  deltas.map((d, i) => isTrackpadWheel(wheel(d, 1000 + i * gapMs, deltaMode), i > 0 ? wheel(deltas[i - 1], 1000 + (i - 1) * gapMs, deltaMode) : undefined))

describe('isTrackpadWheel', () => {
  it('a mouse notch of 100 or 120 px is a mouse wheel, alone or spun fast', () => {
    expect(isTrackpadWheel(wheel(100, 1000))).toBe(false)
    expect(isTrackpadWheel(wheel(-120, 1000))).toBe(false)
    expect(kinds([100, 100, 100, 100], 16)).toEqual([false, false, false, false])
    expect(kinds([120, 120, 120], 30)).toEqual([false, false, false])
  })

  it('Firefox line-mode deltas are a mouse wheel, however small and dense', () => {
    expect(kinds([3, 3, 3, 1], 16, LINE_MODE)).toEqual([false, false, false, false])
  })

  it('a dense burst of small pixel deltas (1-8 px) is a trackpad from its second event on', () => {
    expect(kinds([1, 2, 4, 8, 8, 6, 3, 1], 16)).toEqual([false, true, true, true, true, true, true, true])
    expect(kinds([-2, -5, -8], 8)).toEqual([false, true, true])
  })

  it('a fractional small delta is a trackpad even alone (precision touchpads report fractions)', () => {
    expect(isTrackpadWheel(wheel(4.5, 1000))).toBe(true)
    expect(isTrackpadWheel(wheel(-0.75, 1000))).toBe(true)
  })

  it('anything unsure is a mouse wheel: a lone small integer, small deltas far apart, a big fractional delta', () => {
    expect(isTrackpadWheel(wheel(4, 1000))).toBe(false)
    expect(kinds([4, 4, 4], DENSE_GAP_MS + 1)).toEqual([false, false, false])
    expect(isTrackpadWheel(wheel(TRACKPAD_MAX_DELTA_PX, 1000))).toBe(false)
    expect(isTrackpadWheel(wheel(133.33, 1000))).toBe(false)
  })

  it('a small delta right after a mouse notch is not a trackpad', () => {
    expect(isTrackpadWheel(wheel(4, 1016), wheel(100, 1000))).toBe(false)
  })
})
