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
  /** The storage key, so a `storage` event from another tab can be matched to it. */
  readonly key: string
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

// Loose: fields a newer build added at the top level survive a load/save round trip.
const documentSchema = z.looseObject({
  version: z.literal(1),
  items: z
    .array(itemSchema)
    .refine((list) => new Set(list.map((i) => i.id)).size === list.length),
})

type Extras = Readonly<Record<string, unknown>>

function parseDocument(raw: string): { result: LoadResult; extras: Extras } {
  try {
    const parsed = documentSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return { result: { status: 'corrupt', raw }, extras: {} }
    const { version: _version, items, ...extras } = parsed.data
    return { result: { status: 'ok', items: items as Item[] }, extras }
  } catch {
    return { result: { status: 'corrupt', raw }, extras: {} }
  }
}

export function createLocalItemStorage(
  storage?: Storage,
  key: string = DEFAULT_STORAGE_KEY,
): ItemStorage {
  const resolve = lazyStorage(storage)
  let extras: Extras = {}
  return {
    key,
    load() {
      const read = readRaw(resolve, key)
      if (read.status !== 'raw') {
        extras = {} // a cleared key has no fields left to preserve
        return read
      }
      const parsed = parseDocument(read.raw)
      extras = parsed.extras
      return parsed.result
    },
    save(items) {
      return writeRaw(resolve, key, JSON.stringify({ ...extras, version: 1, items }))
    },
    backupCorrupt(raw) {
      return backupRaw(resolve, key, raw)
    },
  }
}
