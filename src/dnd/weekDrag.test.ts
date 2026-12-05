import type { Item } from '../domain/types'
import { buildElasticScale, scaleAt } from '../ui/weeks/elasticScale'
import { cursorOf, isSameTarget, resolveWeekTarget, weekActionFor } from './weekDrag'
import type { WeekDragEvent } from './weekDrag'

const RANGE = { startMin: 360, endMin: 1440 }
const item = (o: Partial<Item> = {}): Item => ({ id: 'a', title: 'A', date: '2026-12-03', folderId: 'general', done: false, createdAt: 1, ...o })

const eventOf = (over: WeekDragEvent['over'], rest: Partial<WeekDragEvent> = {}, data: object = { itemId: 'a', title: 'A' }): WeekDragEvent => ({
  active: { id: 'grid-drag:a', data: { current: data }, rect: { current: { initial: { top: 300 } } } },
  over,
  ...rest,
})
const weekOver = (date: string) => ({ id: `day:${date}`, data: { current: { week: RANGE } } })
const rectOf = (top: number, height: number) => ({ top, height, left: 0, right: 0, bottom: top + height, width: 0, x: 0, y: top, toJSON: () => ({}) })

describe('resolveWeekTarget', () => {
  it('is null outside a week cell', () => {
    expect(resolveWeekTarget(eventOf(null), null)).toBeNull()
    expect(resolveWeekTarget(eventOf({ id: 'day:2026-12-03' }), null)).toBeNull()
    expect(resolveWeekTarget(eventOf({ id: 'tray', data: { current: undefined } }), null)).toBeNull()
  })

  describe('keyboard', () => {
    const keyboard = new KeyboardEvent('keydown', { key: 'm' })

    it('follows the cursor', () => {
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: keyboard })
      expect(resolveWeekTarget(event, { date: '2026-12-04', minutes: 615 })).toEqual({ date: '2026-12-04', start: '10:15' })
      expect(resolveWeekTarget(event, { date: '2026-12-04', minutes: null })).toEqual({ date: '2026-12-04', start: null })
    })

    it('without a cursor the task keeps its own hour on the cell it is over', () => {
      const withStart = eventOf(weekOver('2026-12-05'), { activatorEvent: keyboard }, { itemId: 'a', title: 'A', start: '09:00' })
      expect(resolveWeekTarget(withStart, null)).toEqual({ date: '2026-12-05', start: '09:00' })
      expect(resolveWeekTarget(eventOf(weekOver('2026-12-05'), { activatorEvent: keyboard }), null)).toEqual({ date: '2026-12-05', start: null })
    })
  })

  describe('pointer', () => {
    const pointer = (clientY: number) => new MouseEvent('pointerdown', { clientY }) as unknown as Event
    const mountCell = () => {
      document.body.innerHTML = `<div role="gridcell" data-date="2026-12-03"><div class="allday-strip"></div>
        <div class="day-timeline"></div></div>`
      const rects = new Map<string, ReturnType<typeof rectOf>>([['day-timeline', rectOf(100, 1080)]])
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        return (rects.get([...this.classList][0]) ?? rectOf(0, 0)) as DOMRect
      })
    }
    afterEach(() => {
      vi.restoreAllMocks()
      document.body.innerHTML = ''
    })

    it('uses the block top (not the pointer) against the timeline, snapped to 15 minutes', () => {
      mountCell()
      // initial top 300, the pointer moved 130 px down: the block top is at 430 = minute 360 + 330 = 11:30.
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(320), delta: { x: 0, y: 130 } })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '11:30' })
    })

    it('uses the tracked pointer instead of the dnd-kit delta (which can lag behind it)', () => {
      mountCell()
      // dnd-kit says 90 px, the pointer really travelled 130: the block top is at 430 = 11:30.
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(320), delta: { x: 0, y: 90 }, pointerY: 450 })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '11:30' })
    })

    it('measures the block where it is now, not where dnd-kit says it started', () => {
      mountCell()
      const block = document.createElement('div')
      block.className = 'task'
      block.dataset.itemId = 'a'
      document.querySelector('.day-timeline')!.append(block)
      const measure = vi.mocked(Element.prototype.getBoundingClientRect)
      const base = measure.getMockImplementation()!
      measure.mockImplementation(function (this: Element) {
        return this === block ? (rectOf(250, 28) as DOMRect) : base.call(this)
      })
      // The stale initial top is 300; the block really is at 250: 250 + 130 = 380 -> minute 360 + 280 -> 10:45.
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(320), delta: { x: 0, y: 130 } })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '10:45' })
    })

    it('measures a chip dragged from the folder panel by its own rect, not the timeline block of the same task', () => {
      mountCell()
      const block = document.createElement('div')
      block.className = 'task'
      block.dataset.itemId = 'a'
      document.querySelector('.day-timeline')!.append(block)
      const measure = vi.mocked(Element.prototype.getBoundingClientRect)
      const base = measure.getMockImplementation()!
      measure.mockImplementation(function (this: Element) {
        return this === block ? (rectOf(900, 28) as DOMRect) : base.call(this)
      })
      // The chip started at 300 and the pointer moved 130: 430 -> 11:30 (the timeline block at 900 must be ignored).
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(320), delta: { x: 0, y: 130 } })
      event.active.id = 'tray-drag:a'
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '11:30' })
    })

    it.each([
      [5, '11:25'],
      [15, '11:30'],
      [60, '11:00'],
    ])('snaps to the step the cell carries (%i min)', (stepMin, start) => {
      mountCell()
      // block top 300 + 127 = 427 -> minute 360 + 327 = 11:27.
      const over = { id: 'day:2026-12-03', data: { current: { week: RANGE, stepMin } } }
      const event = eventOf(over, { activatorEvent: pointer(320), delta: { x: 0, y: 127 } })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start })
    })

    it('takes the block top the shell measured when the drag began over the live one (a widened range moves the block)', () => {
      mountCell()
      const block = document.createElement('div')
      block.className = 'task'
      block.dataset.itemId = 'a'
      document.querySelector('.day-timeline')!.append(block)
      const measure = vi.mocked(Element.prototype.getBoundingClientRect)
      const base = measure.getMockImplementation()!
      measure.mockImplementation(function (this: Element) {
        return this === block ? (rectOf(700, 28) as DOMRect) : base.call(this)
      })
      // Measured at the start: 250. 250 + 130 = 380 -> 10:45 (the block now at 700 must not count).
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(320), delta: { x: 0, y: 130 }, originTop: 250 })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '10:45' })
    })

    it('reads the block top through the row scale the cell carries: the drawn 14:00 line lands at 14:00', () => {
      mountCell()
      const crowd: Item[] = Array.from({ length: 12 }, (_, i) => item({ id: `t${i}`, start: `${String(8 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`, durationMin: 5 }))
      const scale = buildElasticScale(crowd, RANGE, 1080)
      const line = 100 + scaleAt(scale, 14 * 60) * 1080
      // The block was at 300 when the drag began; the pointer moved it to the line.
      const event = eventOf({ id: 'day:2026-12-03', data: { current: { week: RANGE, scale, stepMin: 15 } } }, {
        activatorEvent: pointer(320), delta: { x: 0, y: line - 300 },
      })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '14:00' })
    })

    it('a pointer above the timeline means the all-day strip', () => {
      mountCell()
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(50), delta: { x: 0, y: 0 } })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: null })
    })

    it('falls back to the pointer when the block has no measured origin', () => {
      mountCell()
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(250), delta: { x: 0, y: 180 } })
      event.active.rect = undefined
      // pointer at 430 -> 11:30
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '11:30' })
    })

    it('keeps the own hour when the cell cannot be measured', () => {
      document.body.innerHTML = ''
      const event = eventOf(weekOver('2026-12-03'), { activatorEvent: pointer(250), delta: { x: 0, y: 0 } }, { itemId: 'a', title: 'A', start: '08:00' })
      expect(resolveWeekTarget(event, null)).toEqual({ date: '2026-12-03', start: '08:00' })
      expect(resolveWeekTarget(eventOf(weekOver('2026-12-03')), null)).toEqual({ date: '2026-12-03', start: null })
    })
  })
})

describe('weekActionFor', () => {
  it('schedules a move to another day or hour', () => {
    expect(weekActionFor(item({ start: '09:00' }), { date: '2026-12-04', start: '09:00' })).toEqual({
      type: 'scheduleItem', id: 'a', date: '2026-12-04', start: '09:00',
    })
    expect(weekActionFor(item({ start: '09:00' }), { date: '2026-12-03', start: '09:15' })).toMatchObject({ start: '09:15' })
  })

  it('drops the start for the all-day strip', () => {
    expect(weekActionFor(item({ start: '09:00' }), { date: '2026-12-03', start: null })).toEqual({
      type: 'scheduleItem', id: 'a', date: '2026-12-03',
    })
  })

  it('is null when nothing changes', () => {
    expect(weekActionFor(item({ start: '09:00' }), { date: '2026-12-03', start: '09:00' })).toBeNull()
    expect(weekActionFor(item(), { date: '2026-12-03', start: null })).toBeNull()
  })
})

describe('cursorOf and isSameTarget', () => {
  it('starts from the task day and hour', () => {
    expect(cursorOf({ itemId: 'a', title: 'A', date: '2026-12-03', start: '10:30' })).toEqual({ date: '2026-12-03', minutes: 630 })
    expect(cursorOf({ itemId: 'a', title: 'A', date: '2026-12-03' })).toEqual({ date: '2026-12-03', minutes: null })
  })

  it('has no cursor for an undated task or no data', () => {
    expect(cursorOf({ itemId: 'a', title: 'A', date: null })).toBeNull()
    expect(cursorOf(undefined)).toBeNull()
  })

  it('compares targets by value', () => {
    expect(isSameTarget(null, null)).toBe(true)
    expect(isSameTarget({ date: 'x', start: null }, { date: 'x', start: null })).toBe(true)
    expect(isSameTarget({ date: 'x', start: '09:00' }, { date: 'x', start: null })).toBe(false)
    expect(isSameTarget(null, { date: 'x', start: null })).toBe(false)
  })
})
