import { StrictMode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { createLocalAnnotationStorage, type AnnotationStorage } from './annotationStorage'
import { makePostIt, makeStroke } from './fixtures'
import { MAX_POINTS_PER_STROKE } from './validation'
import { useAnnotations } from './useAnnotations'

const keyOf = (month: string) => `calendario-zoe:notes:v1:${month}`
const stored = (month: string) => JSON.parse(localStorage.getItem(keyOf(month))!)

beforeEach(() => localStorage.clear())

function setup(initialMonth = '2026-11', storage: AnnotationStorage = createLocalAnnotationStorage()) {
  return renderHook(({ month }) => useAnnotations(storage, month), { initialProps: { month: initialMonth } })
}

describe('useAnnotations', () => {
  it('removeStrokes is one history entry: a single undo restores every stroke', () => {
    const { result } = setup()
    act(() => {
      for (const id of ['a', 'b', 'c']) result.current.dispatch({ type: 'addStroke', stroke: makeStroke(id) })
    })
    act(() => result.current.dispatch({ type: 'removeStrokes', ids: ['a', 'b', 'c'] }))
    expect(result.current.annotations.strokes).toHaveLength(0)
    act(() => result.current.undo())
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('starts empty and persists after an action', () => {
    const { result } = setup()
    expect(result.current.annotations).toEqual({ strokes: [], postits: [] })
    expect(localStorage.getItem(keyOf('2026-11'))).toBeNull()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(stored('2026-11').strokes).toHaveLength(1)
  })

  it('loads stored annotations and never renders the previous month data after a switch', () => {
    localStorage.setItem(keyOf('2026-12'), JSON.stringify({ version: 1, strokes: [makeStroke('d')], postits: [] }))
    const storage = createLocalAnnotationStorage()
    const renders: string[] = []
    const { result, rerender } = renderHook(
      ({ month }) => {
        const r = useAnnotations(storage, month)
        renders.push(`${month}:${r.annotations.strokes.map((s) => s.id).join()}`)
        return r
      },
      { initialProps: { month: '2026-11' } },
    )
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('n') }))
    rerender({ month: '2026-12' })
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['d'])
    expect(renders.filter((r) => r.startsWith('2026-12:'))).toEqual(
      Array(renders.filter((r) => r.startsWith('2026-12:')).length).fill('2026-12:d'),
    )
    rerender({ month: '2026-11' })
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['n'])
  })

  it('saves each month under its own key', () => {
    const { result, rerender } = setup()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('n') }))
    rerender({ month: '2026-12' })
    act(() => result.current.dispatch({ type: 'addPostIt', postit: makePostIt('p') }))
    expect(stored('2026-11').strokes.map((s: { id: string }) => s.id)).toEqual(['n'])
    expect(stored('2026-11').postits).toEqual([])
    expect(stored('2026-12').postits).toHaveLength(1)
    expect(stored('2026-12').strokes).toEqual([])
  })

  it('saves a pending change even if the month changes in the same batch', () => {
    const { result, rerender } = setup()
    act(() => {
      result.current.dispatch({ type: 'addStroke', stroke: makeStroke('n') })
      rerender({ month: '2026-12' })
    })
    expect(stored('2026-11').strokes).toHaveLength(1)
  })

  it('keeps history per month', () => {
    const { result, rerender } = setup()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('n') }))
    rerender({ month: '2026-12' })
    expect(result.current.canUndo).toBe(false)
    act(() => result.current.undo())
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('d') }))
    rerender({ month: '2026-11' })
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.undo())
    expect(result.current.annotations.strokes).toEqual([])
    rerender({ month: '2026-12' })
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['d'])
  })

  it('undo and redo restore the snapshot and persist it', () => {
    const { result } = setup()
    const a = makeStroke('a')
    act(() => result.current.dispatch({ type: 'addStroke', stroke: a }))
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('b') }))
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.undo())
    expect(result.current.annotations.strokes).toEqual([a])
    expect(stored('2026-11').strokes).toHaveLength(1)
    expect(result.current.canRedo).toBe(true)
    act(() => result.current.redo())
    expect(result.current.annotations.strokes).toHaveLength(2)
    expect(stored('2026-11').strokes).toHaveLength(2)
    act(() => result.current.redo())
    expect(result.current.annotations.strokes).toHaveLength(2)
  })

  it('a post-it move is one undo step: undo restores the old position', () => {
    const { result } = setup()
    act(() => result.current.dispatch({ type: 'addPostIt', postit: makePostIt('p1', { x: 0.1, y: 0.1 }) }))
    act(() => result.current.dispatch({ type: 'updatePostIt', id: 'p1', patch: { x: 0.5, y: 0.4 } }))
    expect(result.current.annotations.postits[0]).toMatchObject({ x: 0.5, y: 0.4 })
    act(() => result.current.undo())
    expect(result.current.annotations.postits[0]).toMatchObject({ x: 0.1, y: 0.1 })
    expect(stored('2026-11').postits[0]).toMatchObject({ x: 0.1, y: 0.1 })
  })

  it('does not record history for rejected actions', () => {
    const { result } = setup()
    act(() => result.current.dispatch({ type: 'removeStrokes', ids: ['nope'] }))
    expect(result.current.canUndo).toBe(false)
    act(() => result.current.undo())
    expect(result.current.annotations).toEqual({ strokes: [], postits: [] })
  })

  it('applies several dispatches in one act sequentially', () => {
    const { result } = setup()
    act(() => {
      result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') })
      result.current.dispatch({ type: 'addStroke', stroke: makeStroke('b') })
    })
    expect(result.current.annotations.strokes).toHaveLength(2)
  })

  it('round-trips a 1-point and a 5000-point stroke through the hook', () => {
    const one = makeStroke('one', 1)
    const many = makeStroke('many', MAX_POINTS_PER_STROKE)
    const first = setup()
    act(() => first.result.current.dispatch({ type: 'addStroke', stroke: one }))
    act(() => first.result.current.dispatch({ type: 'addStroke', stroke: many }))
    const second = setup()
    expect(second.result.current.annotations.strokes).toEqual([one, many])
  })

  it('never writes while corrupt, until startFresh, and keeps the backup', () => {
    localStorage.setItem(keyOf('2026-11'), '{broken')
    const { result } = setup()
    expect(result.current.storageIssue).toBe('corrupt')
    expect(result.current.backupOk).toBe(true)
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(localStorage.getItem(keyOf('2026-11'))).toBe('{broken')
    expect(localStorage.getItem(`${keyOf('2026-11')}:corrupt-backup`)).toBe('{broken')

    act(() => result.current.startFresh())
    expect(result.current.storageIssue).toBeNull()
    expect(stored('2026-11').strokes[0].id).toBe('a')
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('b') }))
    expect(stored('2026-11').strokes).toHaveLength(2)
    expect(localStorage.getItem(`${keyOf('2026-11')}:corrupt-backup`)).toBe('{broken')
  })

  it('a corrupt month does not block another month', () => {
    localStorage.setItem(keyOf('2026-11'), '{broken')
    const { result, rerender } = setup()
    rerender({ month: '2026-12' })
    expect(result.current.storageIssue).toBeNull()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(stored('2026-12').strokes).toHaveLength(1)
    rerender({ month: '2026-11' })
    expect(result.current.storageIssue).toBe('corrupt')
  })

  it('startFresh is a no-op without a corrupt issue', () => {
    const { result } = setup()
    act(() => result.current.startFresh())
    expect(localStorage.getItem(keyOf('2026-11'))).toBeNull()
  })

  it('exposes backupOk=false when the backup could not be stored', () => {
    const storage: AnnotationStorage = {
      keyOf,
      load: () => ({ status: 'corrupt', raw: 'x' }),
      save: () => ({ ok: true }),
      backupCorrupt: () => false,
    }
    const { result } = setup('2026-11', storage)
    expect(result.current.backupOk).toBe(false)
  })

  it('reports unavailable when the storage cannot be read, and keeps working in memory', () => {
    const storage: AnnotationStorage = {
      keyOf,
      load: () => ({ status: 'unavailable' }),
      save: () => ({ ok: false, reason: 'unavailable' }),
      backupCorrupt: () => true,
    }
    const { result } = setup('2026-11', storage)
    expect(result.current.storageIssue).toBe('unavailable')
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(result.current.annotations.strokes).toHaveLength(1)
    expect(result.current.storageIssue).toBe('unavailable')
  })

  it('on quota keeps the annotations in memory and recovers on a later successful save', () => {
    let full = true
    const inner = createLocalAnnotationStorage()
    const storage: AnnotationStorage = {
      ...inner,
      save: (month, data) => (full ? { ok: false, reason: 'quota' } : inner.save(month, data)),
    }
    const { result } = setup('2026-11', storage)
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(result.current.storageIssue).toBe('quota')
    expect(result.current.annotations.strokes).toHaveLength(1)
    expect(localStorage.getItem(keyOf('2026-11'))).toBeNull()

    full = false
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('b') }))
    expect(result.current.storageIssue).toBeNull()
    expect(stored('2026-11').strokes).toHaveLength(2)
  })

  it('undo and redo write nothing while the month is corrupt', () => {
    localStorage.setItem(keyOf('2026-11'), '{broken')
    const { result } = setup()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    act(() => result.current.undo())
    act(() => result.current.redo())
    expect(localStorage.getItem(keyOf('2026-11'))).toBe('{broken')
  })

  it('treats a malformed month as unavailable, read-only and never touches storage', () => {
    const storage: AnnotationStorage = {
      keyOf,
      load: vi.fn(() => ({ status: 'empty' as const })),
      save: vi.fn(() => ({ ok: true as const })),
      backupCorrupt: vi.fn(() => true),
    }
    for (const bad of ['constructor', '__proto__', '2026-13', '']) {
      const { result } = setup(bad, storage)
      expect(result.current.storageIssue).toBe('unavailable')
      act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
      act(() => result.current.undo())
      act(() => result.current.redo())
      act(() => result.current.startFresh())
      expect(result.current.annotations).toEqual({ strokes: [], postits: [] })
    }
    expect(storage.load).not.toHaveBeenCalled()
    expect(storage.save).not.toHaveBeenCalled()
  })

  it('does not re-render after a save that leaves the issue unchanged', () => {
    let renders = 0
    const storage = createLocalAnnotationStorage()
    const { result } = renderHook(() => {
      renders++
      return useAnnotations(storage, '2026-11')
    })
    const before = renders
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(renders - before).toBe(1)
  })

  it('saves once per change under StrictMode', () => {
    const inner = createLocalAnnotationStorage()
    const save = vi.fn(inner.save)
    const storage: AnnotationStorage = { ...inner, save }
    const { result } = renderHook(() => useAnnotations(storage, '2026-11'), { wrapper: StrictMode })
    expect(save).not.toHaveBeenCalled()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(save).toHaveBeenCalledTimes(1)
  })
})

describe('useAnnotations keeps render free of side effects', () => {
  const corruptStorage = (backupCorrupt: AnnotationStorage['backupCorrupt']): AnnotationStorage => ({
    keyOf,
    load: () => ({ status: 'corrupt', raw: '{broken' }),
    save: () => ({ ok: true }),
    backupCorrupt,
  })

  it('writes the backup of unreadable data after the first render, not during it', () => {
    const backup = vi.fn(() => true)
    const backupsSeenByRender: number[] = []
    renderHook(() => {
      const r = useAnnotations(corruptStorage(backup), '2026-11')
      backupsSeenByRender.push(backup.mock.calls.length)
      return r
    })
    expect(backupsSeenByRender[0]).toBe(0)
    expect(backup).toHaveBeenCalledTimes(1)
    expect(backup).toHaveBeenCalledWith('{broken', '2026-11')
  })

  it('backs up once under StrictMode, and once per corrupt month visited', () => {
    const backup = vi.fn(() => true)
    const storage = corruptStorage(backup)
    const { rerender } = renderHook(({ month }) => useAnnotations(storage, month), {
      wrapper: StrictMode,
      initialProps: { month: '2026-11' },
    })
    expect(backup).toHaveBeenCalledTimes(1)
    rerender({ month: '2026-12' })
    expect(backup).toHaveBeenCalledTimes(2)
    rerender({ month: '2026-11' })
    rerender({ month: '2026-12' })
    expect(backup).toHaveBeenCalledTimes(2)
  })

  it('reports a failed backup after the effects have run', () => {
    const { result } = renderHook(() => useAnnotations(corruptStorage(() => false), '2026-11'), { wrapper: StrictMode })
    expect(result.current.storageIssue).toBe('corrupt')
    expect(result.current.backupOk).toBe(false)
  })

  it('loads a month once per visit, under StrictMode as well, and never writes it back', () => {
    localStorage.setItem(keyOf('2026-11'), JSON.stringify({ version: 1, strokes: [makeStroke('a')], postits: [] }))
    const inner = createLocalAnnotationStorage()
    const save = vi.fn(inner.save)
    const { result } = renderHook(() => useAnnotations({ ...inner, save }, '2026-11'), { wrapper: StrictMode })
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['a'])
    expect(save).not.toHaveBeenCalled()
  })

  it('shows empty history controls for a month never visited before the effects run', () => {
    const { result } = setup()
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)
  })
})

describe('useAnnotations with another tab open (storage event)', () => {
  const fire = (key: string | null) => act(() => { window.dispatchEvent(new StorageEvent('storage', { key })) })
  const write = (month: string, strokes: unknown[]) =>
    localStorage.setItem(keyOf(month), JSON.stringify({ version: 1, strokes, postits: [] }))

  it('reloads the displayed month, drops its history, and writes nothing back', () => {
    const { result } = setup()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('mine') }))
    expect(result.current.canUndo).toBe(true)
    write('2026-11', [makeStroke('mine'), makeStroke('theirs')])
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    fire(keyOf('2026-11'))
    expect(result.current.annotations.strokes.map((s) => s.id)).toEqual(['mine', 'theirs'])
    expect(result.current.canUndo).toBe(false)
    expect(setItem).not.toHaveBeenCalled()
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('later') }))
    expect(stored('2026-11').strokes.map((s: { id: string }) => s.id)).toEqual(['mine', 'theirs', 'later'])
    setItem.mockRestore()
  })

  it('unreadable incoming data shows the corrupt issue and is never overwritten', () => {
    const { result } = setup()
    localStorage.setItem(keyOf('2026-11'), '{broken')
    fire(keyOf('2026-11'))
    expect(result.current.storageIssue).toBe('corrupt')
    act(() => result.current.dispatch({ type: 'addStroke', stroke: makeStroke('a') }))
    expect(localStorage.getItem(keyOf('2026-11'))).toBe('{broken')
    expect(localStorage.getItem(keyOf('2026-11') + ':corrupt-backup')).toBe('{broken')
  })

  it('ignores keys of other months and unrelated keys, and unmount removes the listener', () => {
    const { result, unmount } = setup()
    write('2026-12', [makeStroke('x')])
    fire(keyOf('2026-12')) // not loaded in this tab: nothing to refresh
    fire('unrelated')
    expect(result.current.annotations.strokes).toEqual([])
    unmount()
    const read = vi.spyOn(Storage.prototype, 'getItem')
    fire(null)
    expect(read).not.toHaveBeenCalled()
    read.mockRestore()
  })
})
