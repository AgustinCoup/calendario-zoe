import { z } from 'zod'
import type { Item } from '../domain/types'

export type LoadResult =
  | { status: 'ok'; items: Item[] }
  | { status: 'empty' }
  | { status: 'corrupt'; raw: string }
  | { status: 'unavailable' }

export type SaveResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' }

export interface ItemStorage {
  load(): LoadResult
  save(items: Item[]): SaveResult
  backupCorrupt(raw: string): boolean
}

export const DEFAULT_STORAGE_KEY = 'calendario-zoe:items:v1'
const BACKUP_SUFFIX = ':corrupt-backup'

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  note: z.string().optional(),
  date: z.string().refine(isRealDate).nullable(),
  time: z.string().regex(TIME_PATTERN).optional(),
  priority: z.enum(['high', 'medium', 'low']),
  done: z.boolean(),
  createdAt: z.number(),
})

const documentSchema = z.object({
  version: z.literal(1),
  items: z
    .array(itemSchema)
    .refine((list) => new Set(list.map((i) => i.id)).size === list.length),
})

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  )
}

function parseDocument(raw: string): LoadResult {
  try {
    const parsed = documentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? { status: 'ok', items: parsed.data.items as Item[] } : { status: 'corrupt', raw }
  } catch {
    return { status: 'corrupt', raw }
  }
}

function hasBackupOf(storage: Storage, backupKey: string, raw: string): boolean {
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)
    if (name !== null && name.startsWith(backupKey) && storage.getItem(name) === raw) return true
  }
  return false
}

function writeBackup(storage: Storage, key: string, raw: string): boolean {
  const backupKey = key + BACKUP_SUFFIX
  if (hasBackupOf(storage, backupKey, raw)) return true
  const target = storage.getItem(backupKey) === null ? backupKey : `${backupKey}:${Date.now()}`
  storage.setItem(target, raw)
  return true
}

export function createLocalItemStorage(
  storage?: Storage,
  key: string = DEFAULT_STORAGE_KEY,
): ItemStorage {
  // Resolved lazily: merely reading window.localStorage can throw (blocked site data).
  const resolve = (): Storage => storage ?? window.localStorage
  return {
    load() {
      let raw: string | null
      try {
        raw = resolve().getItem(key)
      } catch {
        return { status: 'unavailable' }
      }
      return raw === null ? { status: 'empty' } : parseDocument(raw)
    },
    save(items) {
      try {
        resolve().setItem(key, JSON.stringify({ version: 1, items }))
        return { ok: true }
      } catch (error) {
        return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unavailable' }
      }
    },
    backupCorrupt(raw) {
      try {
        return writeBackup(resolve(), key, raw)
      } catch {
        return false
      }
    },
  }
}
