import { SCREEN_READER_INSTRUCTIONS, createAnnouncements, describeWeekTarget } from './announcements'

const active = { id: 'a', data: { current: { title: 'Pintar' } }, rect: { current: { initial: null, translated: null } } }
const weekCell = (date: string) => ({ id: `day:${date}`, rect: {} as never, disabled: false, data: { current: { week: { startMin: 360, endMin: 1440 } } } })
const plainCell = { id: 'day:2026-12-03', rect: {} as never, disabled: false, data: { current: undefined } }

describe('describeWeekTarget', () => {
  it('names the day and the time in Spanish', () => {
    expect(describeWeekTarget({ date: '2026-12-03', start: '10:15' })).toBe('jueves 3 de diciembre, 10:15')
  })

  it('says the minutes of a 5-minute step (10:05)', () => {
    expect(describeWeekTarget({ date: '2026-12-03', start: '10:05' })).toBe('jueves 3 de diciembre, 10:05')
  })

  it('says "todo el día" for the all-day strip', () => {
    expect(describeWeekTarget({ date: '2026-12-03', start: null })).toBe('jueves 3 de diciembre, todo el día')
  })
})

describe('announcements over a week cell', () => {
  const target = { date: '2026-12-04', start: '09:30' }
  const announcements = createAnnouncements({}, () => target)

  it('moving, hovering and dropping announce the day and the hour', () => {
    const over = weekCell('2026-12-04') as never
    expect(announcements.onDragMove!({ active: active as never, over } as never)).toBe(
      'Tarea Pintar sobre viernes 4 de diciembre, 09:30.',
    )
    expect(announcements.onDragOver!({ active: active as never, over })).toBe('Tarea Pintar sobre viernes 4 de diciembre, 09:30.')
    expect(announcements.onDragEnd!({ active: active as never, over })).toBe('Tarea Pintar soltada sobre viernes 4 de diciembre, 09:30.')
  })

  it('a cell that is not a week cell keeps the plain description', () => {
    expect(announcements.onDragEnd!({ active: active as never, over: plainCell as never })).toBe(
      'Tarea Pintar soltada sobre jueves 3 de diciembre.',
    )
  })

  it('without a known target the move says nothing and the day name is used', () => {
    const none = createAnnouncements({}, () => null)
    expect(none.onDragMove!({ active: active as never, over: weekCell('2026-12-04') as never } as never)).toBeUndefined()
    expect(none.onDragOver!({ active: active as never, over: weekCell('2026-12-04') as never })).toBe(
      'Tarea Pintar sobre viernes 4 de diciembre.',
    )
  })

  it('a move outside any cell says nothing', () => {
    expect(announcements.onDragMove!({ active: active as never, over: null } as never)).toBeUndefined()
  })
})

describe('screen reader instructions', () => {
  it('give the step of each week view instead of a fixed 15 minutes', () => {
    const text = SCREEN_READER_INSTRUCTIONS.draggable
    expect(text).not.toMatch(/15 en 15/)
    expect(text).toMatch(/5 minutos en una semana, 15 en dos y una hora en tres/)
    expect(text).toMatch(/con Mayús, de hora en hora/)
  })
})
