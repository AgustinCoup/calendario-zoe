import { DURATION_MAX_MIN, DURATION_STEP_MIN, clampDuration, endTimeOf, formatDuration, toMinutes } from './duration'

describe('duration helpers', () => {
  it('keeps the spec constants', () => {
    expect(DURATION_STEP_MIN).toBe(15)
    expect(DURATION_MAX_MIN).toBe(1440)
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

describe('clampDuration keeps a whole number of steps that ends by 24:00', () => {
  it('snaps an off-grid duration and floors the room left in the day', () => {
    expect(clampDuration(10 * 60 + 7, 83)).toBe(90)
    expect(clampDuration(22 * 60 + 7, 120)).toBe(105)
    expect(clampDuration(22 * 60 + 7, 113)).toBe(105)
  })

  it('has at least one step even when less than one step is left', () => {
    expect(clampDuration(23 * 60 + 50, 60)).toBe(15)
  })
})
