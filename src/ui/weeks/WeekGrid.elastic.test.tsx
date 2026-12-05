import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TODAY, cell, item, renderWeeks } from '../../test-utils/weekGridHarness'

describe('WeekGrid all-day strips (spec §6.7)', () => {
  it('gives the all-day strips of a row one height: the busiest day, at most three lines', () => {
    renderWeeks({ count: 2, items: [item('u1'), item('u2'), item('t', { start: '09:00' })] })
    const lines = (key: string) => cell(key).querySelector<HTMLElement>('.allday-strip')?.style.getPropertyValue('--allday-lines')
    expect(lines(TODAY)).toBe('2')
    // An empty day of the same row keeps an (empty) strip of the same height; the other row has none.
    expect(lines('2026-11-23')).toBe('2')
    expect(cell('2026-11-23').querySelector('.allday-strip')?.children).toHaveLength(0)
    expect(cell('2026-12-02').querySelector('.allday-strip')).toBeNull()
  })

  it('a day with more all-day tasks than lines shows two and a "+N más" that opens the day, like the month', async () => {
    const onOpenDay = vi.fn()
    const untimed = Array.from({ length: 5 }, (_, i) => item(`u${i}`, { order: i }))
    renderWeeks({ items: [...untimed, item('x', { date: '2026-11-26' }), item('y', { date: '2026-11-26' }), item('z', { date: '2026-11-26' })], onOpenDay })
    const strip = within(cell(TODAY)).getByTestId('allday-strip')
    expect(within(strip).getAllByTestId('task-block')).toHaveLength(2)
    const more = within(strip).getByRole('button', { name: '+3 más' })
    // Three fit exactly in three lines: no button there.
    expect(within(cell('2026-11-26')).getAllByTestId('task-block')).toHaveLength(3)
    expect(within(cell('2026-11-26')).queryByText(/más/)).toBeNull()
    // The tab-stop cell's button is reachable (as in the month); another day's is not.
    expect(more).toHaveAttribute('tabindex', '0')
    await userEvent.click(more)
    expect(onOpenDay).toHaveBeenCalledExactlyOnceWith(TODAY, more)
  })
})

describe('WeekGrid elastic rows (spec §6.4)', () => {
  // A measured timeline: 300 px tall (jsdom has no layout; 0 would mean linear).
  beforeEach(() => {
    const real = Element.prototype.getBoundingClientRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.classList.contains('day-timeline')
        ? ({ top: 0, height: 300, left: 0, right: 0, bottom: 300, width: 100, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
        : real.call(this)
    })
  })
  afterEach(() => vi.restoreAllMocks())
  const lineTop = (key: string, minute: number) => cell(key).querySelector<HTMLElement>(`.hour-line[data-minute="${minute}"]`)?.style.top

  it('draws the same hour at the same height in all seven days of a row, and rows have their own scale', () => {
    renderWeeks({ count: 2, items: [item('a', { start: '10:00', durationMin: 15 }), item('b', { date: '2026-12-01', start: '18:00', durationMin: 5 })] })
    const firstRow = ['2026-11-23', '2026-11-24', TODAY, '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
    for (const minute of [7 * 60, 11 * 60, 14 * 60]) {
      expect(new Set(firstRow.map((key) => lineTop(key, minute))).size).toBe(1)
    }
    // Not linear: 11:00 is lower than 5/18 of the height (10:00-10:15 got its 16 px), and the other row differs.
    expect(parseFloat(lineTop(TODAY, 11 * 60) ?? '0')).toBeGreaterThan(((11 * 60 - 360) / 1080) * 100)
    expect(lineTop('2026-12-02', 11 * 60)).not.toBe(lineTop(TODAY, 11 * 60))
  })

  it('gives a 15-minute block at least one title line (16 px) once the row is measured', () => {
    renderWeeks({ count: 1, items: [item('a', { start: '10:00', durationMin: 15 })] })
    expect((parseFloat(screen.getByTestId('task-block').style.height) / 100) * 300).toBeGreaterThanOrEqual(16 - 1e-6)
  })

  it('labels only the hours that have room and draws one line per hour of the range', () => {
    renderWeeks({ count: 1 })
    const labels = [...cell(TODAY).querySelectorAll<HTMLElement>('.hour-tick')].map((t) => parseFloat(t.style.top) * 3)
    expect(labels.length).toBeGreaterThan(0)
    for (let i = 1; i < labels.length; i++) expect(labels[i] - labels[i - 1]).toBeGreaterThanOrEqual(12 - 1e-6)
    expect(cell(TODAY).querySelectorAll('.hour-line')).toHaveLength(19)
    expect(cell(TODAY).querySelector('.day-timeline')).toHaveAttribute('data-hours', '18')
  })
})
