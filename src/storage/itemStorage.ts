import { z } from 'zod'
import { isRealDateKey } from '../domain/dates'
import type { Item } from '../domain/types'
import {
  backupRaw, lazyStorage, readRaw, writeRaw,
  type LoadResult as BaseLoadResult, type SaveResult,
} from './safeStorage'

export type LoadResult = BaseLoadResult<{ status: 'ok'; items: Item[] }>

export type { SaveResult }

export interface ItemStorage {
  load(): LoadResult
  save(items: Item[]): SaveResult
  backupCorrupt(raw: string): boolean
}

export const DEFAULT_STORAGE_KEY = 'calendario-zoe:items:v1'

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  note: z.string().optional(),
  date: z.string().refine(isRealDateKey).nullable(),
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

function parseDocument(raw: string): LoadResult {
  try {
    const parsed = documentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? { status: 'ok', items: parsed.data.items as Item[] } : { status: 'corrupt', raw }
  } catch {
    return { status: 'corrupt', raw }
  }
}

export function createLocalItemStorage(
  storage?: Storage,
  key: string = DEFAULT_STORAGE_KEY,
): ItemStorage {
  const resolve = lazyStorage(storage)
  return {
    load() {
      const read = readRaw(resolve, key)
      return read.status === 'raw' ? parseDocument(read.raw) : read
    },
    save(items) {
      return writeRaw(resolve, key, JSON.stringify({ version: 1, items }))
    },
    backupCorrupt(raw) {
      return backupRaw(resolve, key, raw)
    },
  }
}
