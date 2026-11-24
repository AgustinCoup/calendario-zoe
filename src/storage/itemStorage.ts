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
  backupCorrupt(raw: string): void
}

export const DEFAULT_STORAGE_KEY = 'calendario-zoe:items:v1'
const BACKUP_SUFFIX = ':corrupt-backup'

const itemSchema = z.object({
  id: z.string(),
  title: z.string(),
  note: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  time: z.string().optional(),
  priority: z.enum(['high', 'medium', 'low']),
  done: z.boolean(),
  createdAt: z.number(),
})

const documentSchema = z.object({
  version: z.literal(1),
  items: z.array(itemSchema),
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
    return parsed.success ? { status: 'ok', items: parsed.data.items } : { status: 'corrupt', raw }
  } catch {
    return { status: 'corrupt', raw }
  }
}

export function createLocalItemStorage(
  storage: Storage = localStorage,
  key: string = DEFAULT_STORAGE_KEY,
): ItemStorage {
  return {
    load() {
      let raw: string | null
      try {
        raw = storage.getItem(key)
      } catch {
        return { status: 'unavailable' }
      }
      return raw === null ? { status: 'empty' } : parseDocument(raw)
    },
    save(items) {
      try {
        storage.setItem(key, JSON.stringify({ version: 1, items }))
        return { ok: true }
      } catch (error) {
        return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unavailable' }
      }
    },
    backupCorrupt(raw) {
      try {
        storage.setItem(key + BACKUP_SUFFIX, raw)
      } catch {
        // Best effort: the original corrupt value is never overwritten anyway.
      }
    },
  }
}
