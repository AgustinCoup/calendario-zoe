import { useCallback, useEffect, useRef, useState } from 'react'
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

function loadMonth(storage: AnnotationStorage, month: MonthKey): MonthEntry {
  const result = storage.load(month)
  return {
    annotations: result.status === 'ok' ? result.data : createEmptyAnnotations(),
    issue: issueFromLoad(result),
    backupOk: result.status === 'corrupt' ? storage.backupCorrupt(result.raw, month) : true,
  }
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
  if (isValidMonth && !Object.hasOwn(months.current, month)) {
    months.current = { ...months.current, [month]: loadMonth(storage, month) }
  }
  const entry = isValidMonth ? months.current[month] : INVALID_MONTH_ENTRY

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
    if (!isValidMonth) return
    const current = months.current[month].annotations
    const next = annotationsReducer(current, action)
    if (next === current) return
    historyOf(month).push(current)
    replace(month, { annotations: next })
  }, [month, isValidMonth, historyOf, replace])

  const undo = useCallback(() => {
    if (!isValidMonth) return
    const restored = historyOf(month).undo(months.current[month].annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, isValidMonth, historyOf, replace])

  const redo = useCallback(() => {
    if (!isValidMonth) return
    const restored = historyOf(month).redo(months.current[month].annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, isValidMonth, historyOf, replace])

  // Keeps the in-memory annotations (the unreadable data is already backed up) and saves them.
  const startFresh = useCallback(() => {
    if (!isValidMonth || months.current[month].issue !== 'corrupt') return
    saved.current.set(month, null)
    replace(month, { issue: null })
  }, [month, isValidMonth, replace])

  const history = historyOf(month)
  return {
    annotations: entry.annotations,
    dispatch,
    undo,
    redo,
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    /** Live (read when called), for key handlers that run before the next render. */
    canUndoNow: () => historyOf(month).canUndo(),
    canRedoNow: () => historyOf(month).canRedo(),
    storageIssue: entry.issue,
    startFresh,
    backupOk: entry.backupOk,
  }
}
