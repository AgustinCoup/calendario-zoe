import { lazyStorage, readRaw, writeRaw } from '../storage/safeStorage'

export const PREFS_KEY = 'calendario-zoe:prefs:v1'
const PREFS_VERSION = 1

type PrefsDoc = Record<string, unknown>

/** The saved preferences document; anything missing, unreadable or of another version reads as empty. Never throws. */
export function readPrefs(storage?: Storage): PrefsDoc {
  const read = readRaw(lazyStorage(storage), PREFS_KEY)
  if (read.status !== 'raw') return {}
  try {
    const parsed: unknown = JSON.parse(read.raw)
    const isDoc = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    return isDoc && (parsed as PrefsDoc).version === PREFS_VERSION ? (parsed as PrefsDoc) : {}
  } catch {
    return {}
  }
}

/** Merges `patch` into the document, so a preference never erases the others. Best effort: a blocked browser forgets. */
export function patchPrefs(patch: PrefsDoc, storage?: Storage): void {
  writeRaw(lazyStorage(storage), PREFS_KEY, JSON.stringify({ ...readPrefs(storage), version: PREFS_VERSION, ...patch }))
}
