import { announcements, describeTarget } from './announcements'

const active = (title?: string) => ({ id: 'a', data: { current: title === undefined ? undefined : { title } }, rect: { current: { initial: null, translated: null } } })
const over = (id: string) => ({ id, rect: {} as never, disabled: false, data: { current: undefined } })

describe('describeTarget', () => {
  it.each([
    ['tray', 'pendientes'],
    ['priority:high', 'prioridad alta'],
    ['priority:low', 'prioridad baja'],
    ['priority:bogus', 'una zona no válida'],
    ['day:2026-11-24', 'martes 24 de noviembre'],
    ['whatever', 'una zona no válida'],
  ])('%s -> %s', (id, text) => {
    expect(describeTarget(id)).toBe(text)
  })
})

describe('screen reader announcements', () => {
  const a = active('Pintar')
  it('announces lift, hover, drop and cancel in Spanish', () => {
    expect(announcements.onDragStart!({ active: a as never })).toBe('Tarea Pintar recogida.')
    expect(announcements.onDragOver!({ active: a as never, over: over('tray') as never })).toBe('Tarea Pintar sobre pendientes.')
    expect(announcements.onDragEnd!({ active: a as never, over: over('day:2026-11-25') as never })).toBe(
      'Tarea Pintar soltada sobre miércoles 25 de noviembre.',
    )
    expect(announcements.onDragCancel!({ active: a as never, over: null })).toBe('Movimiento cancelado. La tarea Pintar no se ha movido.')
  })

  it('says so when there is no target, and falls back when the title is unknown', () => {
    expect(announcements.onDragOver!({ active: a as never, over: null })).toBe('Tarea Pintar fuera de cualquier destino.')
    expect(announcements.onDragEnd!({ active: a as never, over: null })).toBe('Tarea Pintar soltada fuera de cualquier destino.')
    expect(announcements.onDragStart!({ active: active() as never })).toBe('Tarea sin título recogida.')
  })
})
