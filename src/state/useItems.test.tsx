import { act, renderHook } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder } from '../domain/types'
import { createLocalItemStorage, STORAGE_KEY_V1, STORAGE_KEY_V2, type ItemStorage } from '../storage/itemStorage'
import { createItem } from './itemsReducer'
import { useItems } from './useItems'

const KEY = STORAGE_KEY_V2
const draft = { title: 'Hola', date: null, folderId: 'general' }
const mk = (id: string, now: number) => createItem(draft, [], id, now)
const v2 = (items: unknown[], folders: Folder[] = [GENERAL_FOLDER]) => JSON.stringify({ version: 2, folders, items })
const stubStorage = (over: Partial<ItemStorage>): ItemStorage => ({
  key: KEY,
  load: () => ({ status: 'empty' }),
  save: () => ({ ok: true }),
  backupCorrupt: () => true,
  ...over,
})

beforeEach(() => localStorage.clear())

describe('useItems', () => {
  it('starts empty with the General folder and persists after an action', () => {
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.items).toEqual([])
    expect(result.current.folders).toEqual([GENERAL_FOLDER])
    expect(localStorage.getItem(KEY)).toBeNull()
    act(() => result.current.dispatch({ type: 'add', item: mk('a', 1) }))
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    expect(saved.items).toHaveLength(1)
    expect(saved.folders).toEqual([GENERAL_FOLDER])
  })

  it('persists folder changes', () => {
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    const folder = { id: 'f', name: 'Trabajo', color: '#35629a', createdAt: 3 }
    act(() => result.current.dispatch({ type: 'addFolder', folder }))
    expect(JSON.parse(localStorage.getItem(KEY)!).folders).toEqual([GENERAL_FOLDER, folder])
  })

  it('loads stored items', () => {
    const item = mk('a', 1)
    localStorage.setItem(KEY, v2([item]))
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.items).toEqual([item])
    expect(result.current.storageIssue).toBeNull()
  })

  it('never writes while corrupt, until startFresh, and keeps the backup', () => {
    localStorage.setItem(KEY, '{broken')
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.storageIssue).toBe('corrupt')
    act(() => result.current.dispatch({ type: 'add', item: mk('a', 1) }))
    expect(localStorage.getItem(KEY)).toBe('{broken')
    expect(localStorage.getItem(`${KEY}:corrupt-backup`)).toBe('{broken')

    act(() => result.current.startFresh())
    expect(result.current.storageIssue).toBeNull()
    expect(result.current.items).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(KEY)!).items[0].id).toBe('a')

    act(() => result.current.dispatch({ type: 'add', item: mk('b', 2) }))
    expect(JSON.parse(localStorage.getItem(KEY)!).items).toHaveLength(2)
    expect(localStorage.getItem(`${KEY}:corrupt-backup`)).toBe('{broken')
  })

  it('startFresh is a no-op when there is no corrupt issue', () => {
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    act(() => result.current.startFresh())
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('exposes backupOk=false when the backup could not be stored', () => {
    const storage = stubStorage({ load: () => ({ status: 'corrupt', raw: 'x' }), backupCorrupt: () => false })
    const { result } = renderHook(() => useItems(storage))
    expect(result.current.backupOk).toBe(false)
  })

  it('reports unavailable storage', () => {
    const storage = stubStorage({
      load: () => ({ status: 'unavailable' }),
      save: () => ({ ok: false, reason: 'unavailable' }),
    })
    const { result } = renderHook(() => useItems(storage))
    expect(result.current.storageIssue).toBe('unavailable')
  })

  it('reports quota issues on save and clears them after a successful save', () => {
    let ok = false
    const storage = stubStorage({ save: () => (ok ? { ok: true } : { ok: false, reason: 'quota' }) })
    const { result } = renderHook(() => useItems(storage))
    act(() => result.current.dispatch({ type: 'add', item: mk('a', 1) }))
    expect(result.current.storageIssue).toBe('quota')
    ok = true
    act(() => result.current.dispatch({ type: 'add', item: mk('b', 2) }))
    expect(result.current.storageIssue).toBeNull()
  })
})

describe('useItems migrating from v1', () => {
  const v1 = JSON.stringify({
    version: 1,
    items: [{ id: 'a', title: 'A', date: null, priority: 'high', done: false, createdAt: 1 }],
  })

  it('loads the migrated tasks and persists v2 only', () => {
    localStorage.setItem(STORAGE_KEY_V1, v1)
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    expect(result.current.items).toMatchObject([{ id: 'a', folderId: 'general' }])
    expect(result.current.storageIssue).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY_V1)).toBe(v1)
    act(() => result.current.dispatch({ type: 'toggleDone', id: 'a' }))
    expect(JSON.parse(localStorage.getItem(KEY)!).items[0].done).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY_V1)).toBe(v1)
  })

  it('when the backup fails it works in memory behind the corrupt banner and writes nothing', () => {
    localStorage.setItem(STORAGE_KEY_V1, v1)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    try {
      const { result } = renderHook(() => useItems(createLocalItemStorage()))
      expect(result.current.storageIssue).toBe('corrupt')
      expect(result.current.backupOk).toBe(false)
      expect(result.current.items).toHaveLength(1)
      act(() => result.current.dispatch({ type: 'toggleDone', id: 'a' }))
      expect(result.current.items[0].done).toBe(true)
      expect(localStorage.getItem(KEY)).toBeNull()
      expect(localStorage.getItem(STORAGE_KEY_V1)).toBe(v1)
    } finally {
      setItem.mockRestore()
    }
  })

  it('shows a quota issue when only the v2 write failed after the backup', () => {
    const storage = stubStorage({
      load: () => ({ status: 'ok', items: [mk('a', 1)], folders: [GENERAL_FOLDER], issue: 'quota' }),
    })
    expect(renderHook(() => useItems(storage)).result.current.storageIssue).toBe('quota')
  })
})

describe('useItems with another tab open (storage event)', () => {
  const fire = (key: string | null) => act(() => { window.dispatchEvent(new StorageEvent('storage', { key })) })
  const write = (items: unknown[], folders: Folder[] = [GENERAL_FOLDER]) => localStorage.setItem(KEY, v2(items, folders))

  it('adopts what the other tab saved (items and folders) without writing anything back', () => {
    const mine = mk('mine', 1)
    const theirs = mk('theirs', 2)
    const folder = { id: 'f', name: 'Trabajo', color: '#35629a', createdAt: 3 }
    write([mine])
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    write([mine, theirs], [GENERAL_FOLDER, folder])
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    fire(KEY)
    expect(result.current.items.map((i) => i.id)).toEqual(['mine', 'theirs'])
    expect(result.current.folders).toEqual([GENERAL_FOLDER, folder])
    expect(setItem).not.toHaveBeenCalled()
    // ... and a later local edit keeps both tasks.
    act(() => result.current.dispatch({ type: 'toggleDone', id: 'mine' }))
    expect(JSON.parse(localStorage.getItem(KEY)!).items.map((i: { id: string }) => i.id)).toEqual(['mine', 'theirs'])
    setItem.mockRestore()
  })

  it('unreadable incoming data raises the banner path and overwrites nothing', () => {
    write([mk('a', 1)])
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    localStorage.setItem(KEY, '{broken')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    fire(KEY)
    expect(result.current.storageIssue).toBe('corrupt')
    expect(result.current.items.map((i) => i.id)).toEqual(['a'])
    act(() => result.current.dispatch({ type: 'add', item: mk('b', 2) }))
    expect(localStorage.getItem(KEY)).toBe('{broken')
    expect(setItem.mock.calls.every(([k]) => String(k).includes('corrupt-backup'))).toBe(true)
    setItem.mockRestore()
  })

  it('ignores events for other keys (the v1 key included), and stops listening on unmount', () => {
    write([mk('a', 1)])
    const { result, unmount } = renderHook(() => useItems(createLocalItemStorage()))
    write([])
    fire('some-other-key')
    fire(STORAGE_KEY_V1)
    expect(result.current.items).toHaveLength(1)
    unmount()
    const load = vi.spyOn(Storage.prototype, 'getItem')
    fire(KEY)
    expect(load).not.toHaveBeenCalled()
    load.mockRestore()
  })

  it('a cleared storage (key null) empties the list and keeps only General', () => {
    write([mk('a', 1)], [GENERAL_FOLDER, { id: 'f', name: 'X', color: '#35629a', createdAt: 3 }])
    const { result } = renderHook(() => useItems(createLocalItemStorage()))
    localStorage.clear()
    fire(null)
    expect(result.current.items).toEqual([])
    expect(result.current.folders).toEqual([GENERAL_FOLDER])
  })
})
