import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { Item } from '../domain/types'
import type { ItemStorage, LoadResult } from '../storage/itemStorage'
import { itemsReducer, type Action } from './itemsReducer'

export type StorageIssue = null | 'corrupt' | 'unavailable' | 'quota'

type HookAction = Action | { type: 'reset' }

function hookReducer(state: Item[], action: HookAction): Item[] {
  return action.type === 'reset' ? [] : itemsReducer(state, action)
}

function issueFromLoad(result: LoadResult): StorageIssue {
  if (result.status === 'corrupt') return 'corrupt'
  if (result.status === 'unavailable') return 'unavailable'
  return null
}

export function useItems(storage: ItemStorage) {
  const [initial] = useState(() => {
    const result = storage.load()
    if (result.status === 'corrupt') storage.backupCorrupt(result.raw)
    return result
  })
  const [items, dispatch] = useReducer(
    hookReducer,
    initial,
    (result): Item[] => (result.status === 'ok' ? result.items : []),
  )
  const [storageIssue, setStorageIssue] = useState<StorageIssue>(() => issueFromLoad(initial))
  const lastSaved = useRef<Item[] | null>(null)
  const isFirstRun = useRef(true)

  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false
      lastSaved.current = items
      return
    }
    if (storageIssue === 'corrupt' || lastSaved.current === items) return
    lastSaved.current = items
    const result = storage.save(items)
    setStorageIssue(result.ok ? null : result.reason)
  }, [items, storageIssue, storage])

  const startFresh = useCallback(() => {
    lastSaved.current = null
    dispatch({ type: 'reset' })
    setStorageIssue(null)
  }, [])

  return { items, dispatch: dispatch as (a: Action) => void, storageIssue, startFresh }
}
