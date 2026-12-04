import { durationFromEnd, endError, endFieldOf, shiftEnd } from './endTime'

describe('endFieldOf', () => {
  it('adds the duration to the start', () => expect(endFieldOf('10:07', 37)).toBe('10:44'))
  it('shows midnight as 00:00', () => expect(endFieldOf('23:00', 60)).toBe('00:00'))
})

describe('durationFromEnd', () => {
  it('counts minutes', () => expect(durationFromEnd('10:07', '10:44')).toBe(37))
  it('reads 00:00 as midnight', () => {
    expect(durationFromEnd('22:00', '00:00')).toBe(120)
    expect(durationFromEnd('00:00', '00:00')).toBe(1440)
  })
  it('is null when the end is not after the start', () => {
    expect(durationFromEnd('10:00', '09:00')).toBeNull()
    expect(durationFromEnd('10:00', '10:00')).toBeNull()
  })
})

describe('shiftEnd', () => {
  it('keeps the duration', () => expect(shiftEnd('10:00', '11:30', '11:00')).toBe('12:30'))
  it('caps at midnight', () => expect(shiftEnd('10:00', '23:30', '11:00')).toBe('00:00'))
  it('leaves the end alone when there is no usable duration or start', () => {
    expect(shiftEnd('', '11:00', '12:00')).toBe('12:00')
    expect(shiftEnd('10:00', '', '11:00')).toBe('11:00')
    expect(shiftEnd('10:00', '11:00', '09:00')).toBe('09:00')
  })
})

describe('endError', () => {
  it('is null for an empty or valid end', () => {
    expect(endError('10:00', '')).toBeNull()
    expect(endError('', '')).toBeNull()
    expect(endError('10:00', '10:05')).toBeNull()
  })
  it('asks for a start', () => expect(endError('', '10:00')).toBe('La hora de fin necesita una hora de inicio.'))
  it('wants the end after the start', () => {
    expect(endError('10:00', '09:00')).toBe('La hora de fin debe ser posterior al inicio.')
    expect(endError('10:00', '10:00')).toBe('La hora de fin debe ser posterior al inicio.')
  })
  it('wants at least 5 minutes', () => {
    expect(endError('10:00', '10:04')).toBe('La tarea dura al menos 5 minutos.')
    expect(endError('23:58', '00:00')).toBe('La tarea dura al menos 5 minutos.')
  })
})
