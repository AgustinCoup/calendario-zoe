import { act, renderHook } from '@testing-library/react'
import { createLocalItemStorage } from '../storage/itemStorage'
import { createItem } from './itemsReducer'
import { useItems } from './useItems'

const KEY = 'calendario-zoe:items:v1'
const draft = { title: 'Hola', date: null, priority: 'low' as const }

beforeEach(() => localStorage.clear())

describe('useItems', () => {
  it('starts empty and persists after an action', () => {
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.items).toEqual([])
    expect(localStorage.getItem(KEY)).toBeNull()
    act(() => result.current.dispatch({ type: 'add', item: createItem(draft, 'a', 1) }))
    expect(JSON.parse(localStorage.getItem(KEY)!).items).toHaveLength(1)
  })

  it('loads stored items', () => {
    const item = createItem(draft, 'a', 1)
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items: [item] }))
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.items).toEqual([item])
    expect(result.current.storageIssue).toBeNull()
  })

  it('never writes while corrupt, until startFresh, and keeps the backup', () => {
    localStorage.setItem(KEY, '{broken')
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.storageIssue).toBe('corrupt')
    act(() => result.current.dispatch({ type: 'add', item: createItem(draft, 'a', 1) }))
    expect(localStorage.getItem(KEY)).toBe('{broken')
    expect(localStorage.getItem(`${KEY}:corrupt-backup`)).toBe('{broken')

    act(() => result.current.startFresh())
    expect(result.current.storageIssue).toBeNull()
    expect(result.current.items).toEqual([])
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ version: 1, items: [] })

    act(() => result.current.dispatch({ type: 'add', item: createItem(draft, 'b', 2) }))
    expect(JSON.parse(localStorage.getItem(KEY)!).items).toHaveLength(1)
    expect(localStorage.getItem(`${KEY}:corrupt-backup`)).toBe('{broken')
  })

  it('reports unavailable storage', () => {
    const storage = {
      load: () => ({ status: 'unavailable' as const }),
      save: () => ({ ok: false as const, reason: 'unavailable' as const }),
      backupCorrupt: () => {},
    }
    const { result } = renderHook(() => useItems(storage))
    expect(result.current.storageIssue).toBe('unavailable')
  })

  it('reports quota issues on save and clears them after a successful save', () => {
    let ok = false
    const storage = {
      load: () => ({ status: 'empty' as const }),
      save: () => (ok ? { ok: true as const } : { ok: false as const, reason: 'quota' as const }),
      backupCorrupt: () => {},
    }
    const { result } = renderHook(() => useItems(storage))
    act(() => result.current.dispatch({ type: 'add', item: createItem(draft, 'a', 1) }))
    expect(result.current.storageIssue).toBe('quota')
    ok = true
    act(() => result.current.dispatch({ type: 'add', item: createItem(draft, 'b', 2) }))
    expect(result.current.storageIssue).toBeNull()
  })
})
