import type { Item } from '../domain/types'
import { dayDropId, priorityDropId, resolveDrop, TRAY_DROP_ID } from './resolveDrop'

const item = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea',
  date: '2026-11-24',
  priority: 'medium',
  done: false,
  createdAt: 1,
  ...over,
})

describe('id builders', () => {
  test('use the documented formats', () => {
    expect(dayDropId('2026-11-25')).toBe('day:2026-11-25')
    expect(TRAY_DROP_ID).toBe('tray')
    expect(priorityDropId('low')).toBe('priority:low')
  })
})

describe('resolveDrop', () => {
  test('a different day moves the item there', () => {
    expect(resolveDrop('day:2026-11-25', item())).toEqual({ type: 'moveTo', id: 'a', date: '2026-11-25' })
  })

  test('an undated item can be dropped on a day', () => {
    expect(resolveDrop('day:2026-11-25', item({ date: null }))).toEqual({ type: 'moveTo', id: 'a', date: '2026-11-25' })
  })

  test('the tray makes the item undated', () => {
    expect(resolveDrop('tray', item())).toEqual({ type: 'moveTo', id: 'a', date: null })
  })

  test('a priority group changes the priority', () => {
    expect(resolveDrop('priority:low', item())).toEqual({ type: 'setPriority', id: 'a', priority: 'low' })
  })

  test('the same day, the tray for an undated item, or the same priority do nothing', () => {
    expect(resolveDrop('day:2026-11-24', item())).toBeNull()
    expect(resolveDrop('tray', item({ date: null }))).toBeNull()
    expect(resolveDrop('priority:medium', item())).toBeNull()
  })

  test.each(['', 'nope', 'day:', 'day:abc', 'day:2026-02-30', 'day:2026-13-01', 'day:1800-01-01', 'priority:urgent', 'priority:', 'tray:x', 'Tray', 'day:2026-11-25x'])(
    'malformed or unknown id %j does nothing',
    (id) => {
      expect(resolveDrop(id, item())).toBeNull()
    },
  )
})
