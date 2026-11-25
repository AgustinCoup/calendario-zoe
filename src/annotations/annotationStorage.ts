import {
  backupRaw, lazyStorage, readRaw, writeRaw,
  type LoadResult as BaseLoadResult, type SaveResult,
} from '../storage/safeStorage'
import type { MonthAnnotations, MonthKey } from './types'
import { MONTH_PATTERN, parseAnnotationsDocument } from './validation'

export type LoadResult<T> = BaseLoadResult<{ status: 'ok'; data: T }>

export interface AnnotationStorage {
  /** Storage key of a month, so a `storage` event from another tab can be matched to it. */
  keyOf(month: MonthKey): string
  load(month: MonthKey): LoadResult<MonthAnnotations>
  save(month: MonthKey, a: MonthAnnotations): SaveResult
  /** `month` selects the per-month backup key; without it the copy goes to a generic one. */
  backupCorrupt(raw: string, month?: MonthKey): boolean
}

const DEFAULT_ANNOTATIONS_PREFIX = 'calendario-zoe:notes:v1:'
const DOCUMENT_VERSION = 1
const UNKNOWN_MONTH_SEGMENT = 'unknown'

function parseDocument(raw: string): LoadResult<MonthAnnotations> {
  try {
    const data = parseAnnotationsDocument(JSON.parse(raw))
    return data ? { status: 'ok', data } : { status: 'corrupt', raw }
  } catch {
    return { status: 'corrupt', raw }
  }
}

export function createLocalAnnotationStorage(
  storage?: Storage,
  prefix: string = DEFAULT_ANNOTATIONS_PREFIX,
): AnnotationStorage {
  const resolve = lazyStorage(storage)
  const keyOf = (month: MonthKey) => prefix + month
  return {
    keyOf,
    load(month) {
      if (!MONTH_PATTERN.test(month)) return { status: 'unavailable' }
      const read = readRaw(resolve, keyOf(month))
      return read.status === 'raw' ? parseDocument(read.raw) : read
    },
    save(month, a) {
      if (!MONTH_PATTERN.test(month)) return { ok: false, reason: 'unavailable' }
      return writeRaw(resolve, keyOf(month), JSON.stringify({ ...a, version: DOCUMENT_VERSION }))
    },
    backupCorrupt(raw, month) {
      const valid = month !== undefined && MONTH_PATTERN.test(month)
      return backupRaw(resolve, keyOf(valid ? month : UNKNOWN_MONTH_SEGMENT), raw)
    },
  }
}
