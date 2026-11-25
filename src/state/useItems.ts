import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { Item } from '../domain/types'
import type { ItemStorage } from '../storage/itemStorage'
import { issueFromLoad, type StorageIssue } from '../storage/safeStorage'
import { itemsReducer, type Action } from './itemsReducer'

export type { StorageIssue }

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
  const [backupOk, setBackupOk] = useState(initial.backupOk)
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

  // Another tab wrote the items: adopt its data. It is NOT written back (lastSaved is set to the adopted list), so
  // two open tabs never overwrite each other with a stale copy. Unreadable data goes through the banner path.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== storage.key) return // another key; null means the storage was cleared
      const result = storage.load()
      const isOk = result.status === 'ok'
      const next = isOk ? result.items : result.status === 'empty' ? [] : null
      if (next !== null) {
        lastSaved.current = next
        dispatch({ type: 'replaceAll', items: next })
      }
      setBackupOk(result.status === 'corrupt' ? storage.backupCorrupt(result.raw) : true)
      setStorageIssue(issueFromLoad(result))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [storage])

  // Keeps the in-memory items (the unreadable data is already backed up) and saves them.
  const startFresh = useCallback(() => {
    if (storageIssue !== 'corrupt') return
    lastSaved.current = null
    setStorageIssue(null)
  }, [storageIssue])

  const dispatchAction: (a: Action) => void = dispatch
  return { items, dispatch: dispatchAction, storageIssue, startFresh, backupOk }
}
