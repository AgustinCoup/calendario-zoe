import * as duration from './duration'
import { DURATION_MAX_MIN, DURATION_MIN_MIN, clampDuration, endTimeOf, formatDuration, latestStartMin, toMinutes } from './duration'

describe('duration helpers', () => {
  it('keeps the spec constants; the drag step is no data rule and lives with the drag (dnd/dragStep)', () => {
    expect(DURATION_MAX_MIN).toBe(1440)
    expect('DURATION_STEP_MIN' in duration).toBe(false)
  })
  it.each([['00:00', 0], ['09:30', 570], ['23:59', 1439]])('toMinutes(%s)', (hhmm, minutes) => {
    expect(toMinutes(hhmm)).toBe(minutes)
  })
  it.each([[15, '15 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30 min'], [120, '2 h'], [1440, '24 h']])(
    'formatDuration(%i)',
    (minutes, text) => {
      expect(formatDuration(minutes)).toBe(text)
    },
  )
  it('endTimeOf adds the duration and reaches 24:00 at most', () => {
    expect(endTimeOf('09:30', 90)).toBe('11:00')
    expect(endTimeOf('23:00', 60)).toBe('24:00')
    expect(endTimeOf('00:00', 1440)).toBe('24:00')
  })
})

describe('clampDuration keeps any whole minute count of at least 5 that ends by 24:00', () => {
  it('keeps a free-minute duration as it is', () => {
    expect(clampDuration(600, 37)).toBe(37)
    expect(clampDuration(10 * 60 + 7, 83)).toBe(83)
  })

  it('cuts the duration to the minutes left in the day', () => {
    expect(clampDuration(1430, 60)).toBe(10)
    expect(clampDuration(1438, 5)).toBe(5)
    expect(clampDuration(22 * 60 + 7, 120)).toBe(113)
  })

  it('has at least 5 minutes even when less is left or asked', () => {
    expect(clampDuration(600, 2)).toBe(5)
    expect(clampDuration(23 * 60 + 58, 60)).toBe(5)
  })

  it('rounds a fractional duration to a whole minute', () => {
    expect(clampDuration(600, 37.4)).toBe(37)
  })

  it('exposes the minimum and the latest start', () => {
    expect(DURATION_MIN_MIN).toBe(5)
    expect(latestStartMin).toBe(1435)
  })
})
