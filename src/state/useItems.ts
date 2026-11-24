import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { Item } from '../domain/types'
import type { ItemStorage, LoadResult } from '../storage/itemStorage'
import { itemsReducer, type Action } from './itemsReducer'

export type StorageIssue = null | 'corrupt' | 'unavailable' | 'quota'

function issueFromLoad(result: LoadResult): StorageIssue {
  if (result.status === 'corrupt') return 'corrupt'
  if (result.status === 'unavailable') return 'unavailable'
  return null
}

export function useItems(storage: ItemStorage) {
  const [initial] = useState(() => {
    const result = storage.load()
    const backupOk = result.status === 'corrupt' ? storage.backupCorrupt(result.raw) : true
    return { result, backupOk }
  })
  const [items, dispatch] = useReducer(
    itemsReducer,
    initial.result,
    (result): Item[] => (result.status === 'ok' ? result.items : []),
  )
  const [storageIssue, setStorageIssue] = useState<StorageIssue>(() => issueFromLoad(initial.result))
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

  // Keeps the in-memory items (the unreadable data is already backed up) and saves them.
  const startFresh = useCallback(() => {
    if (storageIssue !== 'corrupt') return
    lastSaved.current = null
    setStorageIssue(null)
  }, [storageIssue])

  const dispatchAction: (a: Action) => void = dispatch
  return { items, dispatch: dispatchAction, storageIssue, startFresh, backupOk: initial.backupOk }
}
