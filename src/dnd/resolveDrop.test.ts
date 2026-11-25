import type { Item } from '../domain/types'
import { dayDropId, isPanelDropId, PANEL_DROP_ID, resolveDrop, TRAY_DROP_ID } from './resolveDrop'

const item = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea',
  date: '2026-11-24',
  folderId: 'general',
  done: false,
  createdAt: 1,
  ...over,
})

describe('id builders', () => {
  test('use the documented formats', () => {
    expect(dayDropId('2026-11-25')).toBe('day:2026-11-25')
    expect(TRAY_DROP_ID).toBe('tray')
    expect(PANEL_DROP_ID).toBe('panel:day')
    expect(isPanelDropId('panel:day')).toBe(true)
    expect(isPanelDropId('day:2026-11-25')).toBe(false)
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

  test('the day panel list is not a drop that changes anything', () => {
    expect(resolveDrop(PANEL_DROP_ID, item())).toBeNull()
  })

  test('the same day, or the tray for an undated item, do nothing', () => {
    expect(resolveDrop('day:2026-11-24', item())).toBeNull()
    expect(resolveDrop('tray', item({ date: null }))).toBeNull()
  })

  test.each(['', 'nope', 'day:', 'day:abc', 'day:2026-02-30', 'day:2026-13-01', 'day:1800-01-01', 'priority:high', 'tray:x', 'Tray', 'day:2026-11-25x'])(
    'malformed or unknown id %j does nothing',
    (id) => {
      expect(resolveDrop(id, item())).toBeNull()
    },
  )
})
