import { useCallback, useEffect, useRef, useState } from 'react'
import { issueFromLoad, type StorageIssue } from '../storage/safeStorage'
import type { AnnotationStorage } from './annotationStorage'
import { annotationsReducer, createEmptyAnnotations } from './annotationsReducer'
import { createHistory, type History } from './history'
import type { AnnotationAction, MonthAnnotations, MonthKey } from './types'

interface MonthEntry {
  annotations: MonthAnnotations
  issue: StorageIssue
  backupOk: boolean
}

type MonthMap = Readonly<Record<MonthKey, MonthEntry>>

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

  if (!(month in months.current)) {
    months.current = { ...months.current, [month]: loadMonth(storage, month) }
  }
  const entry = months.current[month]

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

  useEffect(() => {
    for (const [key, current] of Object.entries(months.current)) {
      if (!saved.current.has(key)) {
        saved.current.set(key, current.annotations) // just loaded: nothing to write
        continue
      }
      if (current.issue === 'corrupt' || saved.current.get(key) === current.annotations) continue
      saved.current.set(key, current.annotations)
      const result = storage.save(key, current.annotations)
      replace(key, { issue: result.ok ? null : result.reason })
    }
  })

  const dispatch = useCallback((action: AnnotationAction) => {
    const current = months.current[month].annotations
    const next = annotationsReducer(current, action)
    if (next === current) return
    historyOf(month).push(current)
    replace(month, { annotations: next })
  }, [month, historyOf, replace])

  const undo = useCallback(() => {
    const restored = historyOf(month).undo(months.current[month].annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, historyOf, replace])

  const redo = useCallback(() => {
    const restored = historyOf(month).redo(months.current[month].annotations)
    if (restored) replace(month, { annotations: restored })
  }, [month, historyOf, replace])

  // Keeps the in-memory annotations (the unreadable data is already backed up) and saves them.
  const startFresh = useCallback(() => {
    if (months.current[month].issue !== 'corrupt') return
    saved.current.set(month, null)
    replace(month, { issue: null })
  }, [month, replace])

  const history = historyOf(month)
  return {
    annotations: entry.annotations,
    dispatch,
    undo,
    redo,
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    storageIssue: entry.issue,
    startFresh,
    backupOk: entry.backupOk,
  }
}
