import { z } from 'zod'
import { isRealDateKey } from '../domain/dates'
import { GENERAL_FOLDER, GENERAL_FOLDER_ID } from '../domain/folders'
import type { Item, ItemsState } from '../domain/types'

const STRICT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const LOOSE_TIME = /^\s*(\d{1,2}):(\d{1,2})\s*$/
const MAX_HOUR = 23
const MAX_MINUTE = 59
const MEDIUM_RANK = 1
const PRIORITY_RANK: Readonly<Record<string, number>> = { high: 0, medium: MEDIUM_RANK, low: 2 }

// Loose: fields this build does not know survive the migration. Priority is read only to reproduce the v1 order.
const v1ItemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  note: z.string().optional(),
  date: z.string().refine(isRealDateKey).nullable(),
  time: z.string().optional(),
  priority: z.unknown(),
  done: z.boolean(),
  createdAt: z.number(),
})

const v1DocumentSchema = z.looseObject({
  version: z.literal(1),
  items: z.array(v1ItemSchema).refine((list) => new Set(list.map((i) => i.id)).size === list.length),
})

type V1Item = z.infer<typeof v1ItemSchema>

const pad = (n: string): string => n.padStart(2, '0')

/** `HH:MM` for a strict or unambiguous loose time ("9:5", "9:05"); null when it cannot be read as one. */
function normaliseTime(time: string): string | null {
  if (STRICT_TIME.test(time)) return time
  const loose = LOOSE_TIME.exec(time)
  if (!loose || Number(loose[1]) > MAX_HOUR || Number(loose[2]) > MAX_MINUTE) return null
  return `${pad(loose[1])}:${pad(loose[2])}`
}

const rankOf = (priority: unknown): number =>
  (typeof priority === 'string' ? PRIORITY_RANK[priority] : undefined) ?? MEDIUM_RANK

/** The v1 display order of a day: finished last, then priority, then time (none last), then creation. */
function compareV1(a: V1Item, b: V1Item): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  if (rankOf(a.priority) !== rankOf(b.priority)) return rankOf(a.priority) - rankOf(b.priority)
  const [timeA, timeB] = [a.time ?? '', b.time ?? '']
  if (timeA !== timeB) {
    if (!timeA) return 1
    if (!timeB) return -1
    return timeA < timeB ? -1 : 1
  }
  return a.createdAt - b.createdAt
}

function convert(item: V1Item, order: number | undefined): Item {
  const { priority: _priority, time, ...rest } = item
  const start = time ? normaliseTime(time) : null
  return {
    ...rest,
    folderId: GENERAL_FOLDER_ID,
    ...(start ? { start } : {}),
    ...(time && !start ? { legacyTime: time } : {}),
    ...(order === undefined ? {} : { order }),
  }
}

/** Dense 0..n-1 order, per day (undated tasks are one group), over the tasks without a readable start. */
function orderById(items: readonly V1Item[]): Map<string, number> {
  const groups = new Map<string | null, V1Item[]>()
  for (const item of items) {
    if (item.time && normaliseTime(item.time)) continue
    const group = groups.get(item.date)
    if (group) group.push(item)
    else groups.set(item.date, [item])
  }
  const orders = new Map<string, number>()
  for (const group of groups.values()) {
    group.sort(compareV1).forEach((item, index) => orders.set(item.id, index))
  }
  return orders
}

/**
 * Turns a parsed v1 document into the v2 data: every task goes to General, `priority` is dropped, `time` becomes
 * `start` (or `legacyTime` when unreadable) and the untimed tasks keep their v1 display order as `order`.
 * Throws when the document is not a valid v1 one, so a document is never migrated halfway.
 */
export function migrateV1(raw: unknown): ItemsState {
  const doc = v1DocumentSchema.parse(raw)
  const orders = orderById(doc.items)
  return {
    items: doc.items.map((item) => convert(item, orders.get(item.id))),
    folders: [GENERAL_FOLDER],
  }
}
