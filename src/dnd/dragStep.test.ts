import { DEFAULT_DRAG_STEP_MIN, DRAG_STEP_MIN, SHIFT_STEP_MIN, snapEnd, snapToStep, stepFrom } from './dragStep'

describe('DRAG_STEP_MIN (spec §6.6: fixed per view)', () => {
  it('is 5 minutes in one week, 15 in two and an hour in three; Shift is an hour', () => {
    expect(DRAG_STEP_MIN).toEqual({ 1: 5, 2: 15, 3: 60 })
    expect(SHIFT_STEP_MIN).toBe(60)
    expect(DEFAULT_DRAG_STEP_MIN).toBe(15)
  })
})

describe('snapToStep rounds to the absolute clock grid', () => {
  it.each([
    [607, 5, 605],
    [608, 5, 610],
    [607, 15, 600],
    [608, 15, 615],
    [637, 60, 660],
    [629, 60, 600],
    [0, 60, 0],
    [1440, 5, 1440],
  ])('%i on a %i-minute grid is %i', (minutes, step, expected) => {
    expect(snapToStep(minutes, step)).toBe(expected)
  })
})

describe('stepFrom: off the grid it first aligns in that direction, on the grid it moves a whole step', () => {
  it.each([
    [607, 5, 1, 610],
    [607, 5, -1, 605],
    [607, 15, 1, 615],
    [607, 15, -1, 600],
    [607, 60, 1, 660],
    [607, 60, -1, 600],
    [600, 5, 1, 605],
    [600, 5, -1, 595],
    [600, 15, 1, 615],
    [600, 60, -1, 540],
  ] as const)('from %i on a %i grid, direction %i -> %i', (minutes, step, direction, expected) => {
    expect(stepFrom(minutes, step, direction)).toBe(expected)
  })
})

describe('snapEnd: the end on the grid, at least the first grid point 5 minutes after the start, at most 24:00', () => {
  it('rounds the end to the grid (10:37 stretched in 3 weeks ends at 11:00, never 11:37)', () => {
    expect(snapEnd(637, 650, 60)).toBe(660)
    expect(snapEnd(637, 700, 60)).toBe(720)
    expect(snapEnd(600, 652, 15)).toBe(645)
    expect(snapEnd(600, 652, 5)).toBe(650)
  })

  it('keeps at least 5 minutes, rounded up to the next grid point', () => {
    expect(snapEnd(600, 601, 5)).toBe(605)
    expect(snapEnd(600, 0, 15)).toBe(615)
    expect(snapEnd(607, 0, 5)).toBe(615)
    expect(snapEnd(637, 0, 60)).toBe(660)
  })

  it('never ends after 24:00', () => {
    expect(snapEnd(1430, 1500, 5)).toBe(1440)
    expect(snapEnd(1327, 9999, 60)).toBe(1440)
    expect(snapEnd(1435, 1436, 60)).toBe(1440)
  })
})
