// Pieces shared by every localStorage-backed store (items, annotations).

export type SaveResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' }

/** Loading outcome common to every store; `Ok` is the store-specific success payload. */
export type LoadResult<Ok extends { status: 'ok' }> =
  | Ok
  | { status: 'empty' }
  | { status: 'corrupt'; raw: string }
  | { status: 'unavailable' }

export type StorageIssue = null | 'corrupt' | 'unavailable' | 'quota'

type RawRead = { status: 'raw'; raw: string } | { status: 'empty' } | { status: 'unavailable' }

const BACKUP_SUFFIX = ':corrupt-backup'

export function issueFromLoad(result: { status: 'ok' | 'empty' | 'corrupt' | 'unavailable' }): StorageIssue {
  if (result.status === 'corrupt') return 'corrupt'
  if (result.status === 'unavailable') return 'unavailable'
  return null
}

/**
 * Resolved lazily: merely reading window.localStorage can throw (blocked site data),
 * so it must not happen at construction time.
 */
export function lazyStorage(storage?: Storage): () => Storage {
  return () => storage ?? window.localStorage
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  )
}

export function readRaw(resolve: () => Storage, key: string): RawRead {
  try {
    const raw = resolve().getItem(key)
    return raw === null ? { status: 'empty' } : { status: 'raw', raw }
  } catch {
    return { status: 'unavailable' }
  }
}

export function writeRaw(resolve: () => Storage, key: string, raw: string): SaveResult {
  try {
    resolve().setItem(key, raw)
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unavailable' }
  }
}

function hasBackupOf(storage: Storage, backupKey: string, raw: string): boolean {
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)
    if (name !== null && name.startsWith(backupKey) && storage.getItem(name) === raw) return true
  }
  return false
}

function freeBackupKey(storage: Storage, backupKey: string): string {
  if (storage.getItem(backupKey) === null) return backupKey
  const stamped = `${backupKey}:${Date.now()}`
  let candidate = stamped
  for (let n = 1; storage.getItem(candidate) !== null; n++) candidate = `${stamped}-${n}`
  return candidate
}

/**
 * Stores `raw` under `backupKey` (timestamped when that one is taken), never overwriting an earlier copy;
 * a copy of the same text that already exists counts as stored. Returns false when it could not be stored.
 */
export function backupRawTo(resolve: () => Storage, backupKey: string, raw: string): boolean {
  try {
    const storage = resolve()
    if (hasBackupOf(storage, backupKey, raw)) return true
    storage.setItem(freeBackupKey(storage, backupKey), raw)
    return true
  } catch {
    return false
  }
}

/** Backs up unreadable data of `key` under `<key>:corrupt-backup`; see backupRawTo. */
export function backupRaw(resolve: () => Storage, key: string, raw: string): boolean {
  return backupRawTo(resolve, key + BACKUP_SUFFIX, raw)
}
