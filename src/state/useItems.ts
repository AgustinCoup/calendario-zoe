import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { GENERAL_FOLDER } from '../domain/folders'
import type { ItemsState } from '../domain/types'
import type { ItemStorage, LoadResult } from '../storage/itemStorage'
import { issueFromLoad, type StorageIssue } from '../storage/safeStorage'
import { itemsReducer, type Action } from './itemsReducer'

export type { StorageIssue }

const emptyState = (): ItemsState => ({ items: [], folders: [GENERAL_FOLDER] })

const isSameState = (a: ItemsState | null, b: ItemsState): boolean =>
  a !== null && a.items === b.items && a.folders === b.folders

const stateOf = (result: LoadResult): ItemsState | null => {
  if (result.status === 'ok') return { items: result.items, folders: result.folders }
  return result.status === 'empty' ? emptyState() : null
}

/**
 * What the banner shows for a load. A migration that could not be backed up behaves exactly like unreadable data:
 * the migrated tasks are usable in memory, nothing is written, and "start fresh" is the user's call.
 */
function issueOf(result: LoadResult): StorageIssue {
  if (result.status === 'ok' && result.issue) return result.issue === 'migration-backup-failed' ? 'corrupt' : result.issue
  return issueFromLoad(result)
}

export function useItems(storage: ItemStorage) {
  const [initial] = useState(() => {
    const result = storage.load()
    const isBackupPending = result.status === 'corrupt' || (result.status === 'ok' && result.issue === 'migration-backup-failed')
    const backupOk = result.status === 'corrupt' ? storage.backupCorrupt(result.raw) : !isBackupPending
    return { result, backupOk }
  })
  const [state, dispatch] = useReducer(itemsReducer, initial.result, (result): ItemsState => stateOf(result) ?? emptyState())
  const [storageIssue, setStorageIssue] = useState<StorageIssue>(() => issueOf(initial.result))
  const [backupOk, setBackupOk] = useState(initial.backupOk)
  const lastSaved = useRef<ItemsState | null>(null)
  const isFirstRun = useRef(true)

  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false
      lastSaved.current = state
      return
    }
    if (storageIssue === 'corrupt' || isSameState(lastSaved.current, state)) return
    lastSaved.current = state
    const result = storage.save(state)
    setStorageIssue(result.ok ? null : result.reason)
  }, [state, storageIssue, storage])

  // Another tab wrote the items: adopt its data. It is NOT written back (lastSaved is set to the adopted state), so
  // two open tabs never overwrite each other with a stale copy. Unreadable data goes through the banner path.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== storage.key) return // another key; null means the storage was cleared
      const result = storage.load()
      const next = stateOf(result)
      if (next !== null) {
        lastSaved.current = next
        dispatch({ type: 'replaceAll', ...next })
      }
      setBackupOk(result.status === 'corrupt' ? storage.backupCorrupt(result.raw) : true)
      setStorageIssue(issueOf(result))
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
  return { items: state.items, folders: state.folders, dispatch: dispatchAction, storageIssue, startFresh, backupOk }
}
