import { z } from 'zod'
import { isRealDateKey } from '../domain/dates'
import { DURATION_MAX_MIN, DURATION_STEP_MIN } from '../domain/duration'
import { adoptOrphans, isValidFolderColor, withGeneralFolder } from '../domain/folders'
import type { Folder, Item, ItemsState } from '../domain/types'
import { migrateV1 } from './migrate'
import {
  backupRaw, backupRawTo, lazyStorage, readRaw, writeRaw,
  type LoadResult as BaseLoadResult, type SaveResult,
} from './safeStorage'

/** Set on an `ok` load when the data is usable but could not be (fully) persisted by the migration. */
export type LoadIssue = 'migration-backup-failed' | 'quota' | 'unavailable'

export type LoadResult = BaseLoadResult<{ status: 'ok'; items: Item[]; folders: Folder[]; issue?: LoadIssue }>

export type { SaveResult }

export interface ItemStorage {
  /** The storage key, so a `storage` event from another tab can be matched to it. */
  readonly key: string
  load(): LoadResult
  save(state: ItemsState): SaveResult
  backupCorrupt(raw: string): boolean
}

/** The v1 document: read once to migrate it, then left alone (it is the rollback copy). */
export const STORAGE_KEY_V1 = 'calendario-zoe:items:v1'
export const STORAGE_KEY_V2 = 'calendario-zoe:items:v2'
export const DEFAULT_STORAGE_KEY = STORAGE_KEY_V2
export const MIGRATION_BACKUP_KEY = 'calendario-zoe:items:migration-backup-v1'

const DOCUMENT_VERSION = 2
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  note: z.string().optional(),
  date: z.string().refine(isRealDateKey).nullable(),
  folderId: z.string(),
  order: z.number().optional(),
  start: z.string().regex(TIME_PATTERN).optional(),
  durationMin: z.number().int().multipleOf(DURATION_STEP_MIN).min(DURATION_STEP_MIN).max(DURATION_MAX_MIN).optional(),
  legacyTime: z.string().optional(),
  done: z.boolean(),
  createdAt: z.number(),
})

const folderSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  color: z.string().refine(isValidFolderColor),
  createdAt: z.number(),
})

const hasUniqueIds = (list: readonly { id: string }[]) => new Set(list.map((e) => e.id)).size === list.length

// Loose: fields a newer build added at the top level survive a load/save round trip.
const documentSchema = z.looseObject({
  version: z.literal(DOCUMENT_VERSION),
  folders: z.array(folderSchema).refine(hasUniqueIds),
  items: z.array(itemSchema).refine(hasUniqueIds),
})

type Extras = Readonly<Record<string, unknown>>
type Parsed = { result: LoadResult; extras: Extras }

const corrupt = (raw: string): Parsed => ({ result: { status: 'corrupt', raw }, extras: {} })

function parseDocument(raw: string): Parsed {
  try {
    const parsed = documentSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return corrupt(raw)
    const { version: _version, items, folders, ...extras } = parsed.data
    const allFolders = withGeneralFolder(folders)
    return {
      result: { status: 'ok', items: adoptOrphans(items as Item[], allFolders), folders: allFolders },
      extras,
    }
  } catch {
    return corrupt(raw)
  }
}

function migrate(raw: string): { state: ItemsState; extras: Extras } | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    const { version: _version, items: _items, ...extras } = parsed as Record<string, unknown>
    const state = migrateV1(parsed)
    // A v1 item's unknown fields may collide with v2 ones (start, order...): never write what the next load would reject.
    if (!documentSchema.safeParse({ version: DOCUMENT_VERSION, ...state }).success) return null
    return { state, extras }
  } catch {
    return null
  }
}

export function createLocalItemStorage(
  storage?: Storage,
  key: string = STORAGE_KEY_V2,
  legacyKey: string = STORAGE_KEY_V1,
): ItemStorage {
  const resolve = lazyStorage(storage)
  let extras: Extras = {}

  const write = (state: ItemsState): SaveResult =>
    writeRaw(resolve, key, JSON.stringify({ ...extras, version: DOCUMENT_VERSION, folders: state.folders, items: state.items }))

  // The v1 document becomes v2 only after it was copied to the backup key; without that copy nothing is written.
  const loadLegacy = (): LoadResult => {
    const read = readRaw(resolve, legacyKey)
    if (read.status !== 'raw') return read
    const migrated = migrate(read.raw)
    if (!migrated) return { status: 'corrupt', raw: read.raw }
    extras = migrated.extras
    if (!backupRawTo(resolve, MIGRATION_BACKUP_KEY, read.raw)) {
      return { status: 'ok', ...migrated.state, issue: 'migration-backup-failed' }
    }
    const saved = write(migrated.state)
    return { status: 'ok', ...migrated.state, ...(saved.ok ? {} : { issue: saved.reason }) }
  }

  return {
    key,
    load() {
      extras = {} // a cleared key has no fields left to preserve
      const read = readRaw(resolve, key)
      if (read.status === 'unavailable') return read
      if (read.status === 'empty') return loadLegacy()
      const parsed = parseDocument(read.raw)
      extras = parsed.extras
      return parsed.result
    },
    save: write,
    backupCorrupt(raw) {
      return backupRaw(resolve, key, raw)
    },
  }
}
