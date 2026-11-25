import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { issueFromLoad, type StorageIssue } from '../storage/safeStorage'
import type { AnnotationStorage } from './annotationStorage'
import { annotationsReducer, createEmptyAnnotations } from './annotationsReducer'
import { createHistory, type History } from './history'
import type { AnnotationAction, MonthAnnotations, MonthKey } from './types'
import { MONTH_PATTERN } from './validation'

interface MonthEntry {
  annotations: MonthAnnotations
  issue: StorageIssue
  backupOk: boolean
}

type MonthMap = Readonly<Record<MonthKey, MonthEntry>>

// A malformed month key never reaches the storage: it is shown empty, flagged
// 'unavailable' and read-only (dispatch/undo/redo do nothing).
const INVALID_MONTH_ENTRY: MonthEntry = {
  annotations: createEmptyAnnotations(),
  issue: 'unavailable',
  backupOk: true,
}

/** A month as read from storage. `unreadable` is the raw text still to be backed up (an effect does that, never render). */
interface ReadMonth {
  entry: MonthEntry
  unreadable: string | null
}

/** Reads a month: no writes and no state, so it is safe to call while rendering. */
function readMonth(storage: AnnotationStorage, month: MonthKey): ReadMonth {
  const result = storage.load(month)
  return {
    entry: {
      annotations: result.status === 'ok' ? result.data : createEmptyAnnotations(),
      issue: issueFromLoad(result),
      backupOk: true,
    },
    unreadable: result.status === 'corrupt' ? result.raw : null,
  }
}

/** Reads a month and backs up unreadable data at once: for event handlers and effects only. */
function loadMonth(storage: AnnotationStorage, month: MonthKey): MonthEntry {
  const { entry, unreadable } = readMonth(storage, month)
  return unreadable === null ? entry : { ...entry, backupOk: storage.backupCorrupt(unreadable, month) }
}

/**
 * Annotations of one month at a time. Every visited month is loaded once, saved under its
 * own key and keeps its own undo/redo history; the returned state is derived from `month`,
 * so switching months never shows the previous month's data.
 */
export function useAnnotations(storage: AnnotationStorage, month: MonthKey) {
  // The ref is the source of truth (so several dispatches in one batch compose);
  // the counter only asks React to re-render after it changes.
  const months = useRef<MonthMap>({})
  const histories = useRef(new Map<MonthKey, History<MonthAnnotations>>())
  const saved = useRef(new Map<MonthKey, MonthAnnotations | null>())
  const [, setRevision] = useState(0)
  const rerender = useCallback(() => setRevision((n) => n + 1), [])

  const isValidMonth = MONTH_PATTERN.test(month)
  // A month not adopted yet is read while rendering (a pure read, so the first paint is already right);
  // the effect below adopts it into the ref and writes the backup of unreadable data.
  const fresh = useMemo(
    () => (isValidMonth && !Object.hasOwn(months.current, month) ? readMonth(storage, month) : null),
    [storage, month, isValidMonth],
  )
  const entry = isValidMonth ? (months.current[month] ?? fresh?.entry ?? INVALID_MONTH_ENTRY) : INVALID_MONTH_ENTRY

  const historyOf = useCallback((key: MonthKey) => {
    const existing = histories.current.get(key)
    if (existing) return existing
    const created = createHistory<MonthAnnotations>()
    histories.current.set(key, created)
    return created
  }, [])

  const replace = useCallback((key: MonthKey, patch: Partial<MonthEntry>) => {
    months.current = { ...months.current, [key]: { ...months.current[key], ...patch } }
    rerender()
  }, [rerender])

  // Runs before `persist`, so a month just adopted counts as saved. The guard makes StrictMode's second run a no-op.
  useEffect(() => {
    if (!fresh || Object.hasOwn(months.current, month)) return
    months.current = { ...months.current, [month]: fresh.entry }
    if (fresh.unreadable === null) return
    const backupOk = storage.backupCorrupt(fresh.unreadable, month)
    if (!backupOk) replace(month, { backupOk })
  }, [fresh, month, storage, replace])

  const persist = useCallback(() => {
    for (const [key, current] of Object.entries(months.current)) {
      if (!saved.current.has(key)) {
        saved.current.set(key, current.annotations) // just loaded: nothing to write
        continue
      }
      if (current.issue === 'corrupt' || saved.current.get(key) === current.annotations) continue
      saved.current.set(key, current.annotations)
      const result = storage.save(key, current.annotations)
      const issue = result.ok ? null : result.reason
      if (issue !== current.issue) replace(key, { issue })
    }
  }, [storage, replace])

  useEffect(persist)

  // Closing or hiding the page: what a pending draft just committed is saved now, not on a render that may never come.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') persist()
    }
    window.addEventListener('pagehide', persist)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('pagehide', persist)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [persist])

  // Another tab wrote a month this tab has loaded: adopt its data instead of overwriting it later with a stale copy.
  // It is NOT written back (it counts as saved) and the month's history is dropped, since its snapshots predate it.
  // Unreadable data goes through the usual banner path (backup, no overwrite).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const changed = Object.keys(months.current).filter((m) => e.key === null || storage.keyOf(m) === e.key)
      if (changed.length === 0) return
      for (const m of changed) {
        const reloaded = loadMonth(storage, m)
        months.current = { ...months.current, [m]: reloaded }
        saved.current.set(m, reloaded.annotations)
        histories.current.delete(m)
      }
      rerender()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [storage, rerender])

  const dispatch = useCallback((action: AnnotationAction) => {
    const adopted = isValidMonth ? months.current[month] : undefined
    if (!adopted) return
    const current = adopted.annotations
    const next = annotationsReducer(current, action)
    if (next === current) return
    historyOf(month).push(current)
    replace(month, { annotations: next })
  }, [month, isValidMonth, historyOf, replace])

  const undo = useCallback(() => {
    const adopted = isValidMonth ? months.current[month] : undefined
    if (!adopted) return
    const restored = historyOf(month).undo(adopted.annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, isValidMonth, historyOf, replace])

  const redo = useCallback(() => {
    const adopted = isValidMonth ? months.current[month] : undefined
    if (!adopted) return
    const restored = historyOf(month).redo(adopted.annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, isValidMonth, historyOf, replace])

  // Keeps the in-memory annotations (the unreadable data is already backed up) and saves them.
  const startFresh = useCallback(() => {
    if (!isValidMonth || months.current[month]?.issue !== 'corrupt') return
    saved.current.set(month, null)
    replace(month, { issue: null })
  }, [month, isValidMonth, replace])

  // Not `historyOf`: that would create the month's history while rendering.
  const history = histories.current.get(month)
  return {
    annotations: entry.annotations,
    dispatch,
    undo,
    redo,
    canUndo: history?.canUndo() ?? false,
    canRedo: history?.canRedo() ?? false,
    /** Live (read when called), for key handlers that run before the next render. */
    canUndoNow: () => historyOf(month).canUndo(),
    canRedoNow: () => historyOf(month).canRedo(),
    storageIssue: entry.issue,
    startFresh,
    backupOk: entry.backupOk,
  }
}
