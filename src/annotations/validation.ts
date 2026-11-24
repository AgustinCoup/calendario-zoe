import { z } from 'zod'
import {
  BRUSH_COLORS, BRUSH_WIDTHS, POSTIT_COLORS,
  type MonthAnnotations, type PostIt, type Stroke,
} from './types'

/*
 * The ONE validator for annotations: used when a stroke / post-it is added and when a
 * stored document is loaded. Rule:
 *  - invalid structure or unrecoverable values (wrong types, NaN/Infinity, unknown color or
 *    width, stroke coordinates outside 0-1, empty or over-long strokes, post-it w/h <= 0,
 *    duplicate ids, too many strokes/post-its) are INVALID: the reducer rejects the
 *    action; a stored document is treated as corrupt (backed up, never overwritten);
 *  - recoverable values are normalised: post-it text over MAX_POSTIT_TEXT is trimmed and
 *    finite post-it x/y/w/h are clamped (x,y in 0..1, w,h in MIN_POSTIT_SIZE..1), and
 *    stroke points are rounded to POINT_DECIMALS decimals to bound the stored size.
 *  - unknown extra keys are kept (loose objects, like the items schema) so a newer
 *    build's fields survive a load/save by an older one; they can never override a
 *    validated field.
 */

export const MAX_POINTS_PER_STROKE = 5_000
export const MAX_STROKES_PER_MONTH = 500
export const MAX_POSTITS_PER_MONTH = 100
export const MAX_POSTIT_TEXT = 500
export const MIN_POSTIT_SIZE = 0.05
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export const POINT_DECIMALS = 4
const POINT_SCALE = 10 ** POINT_DECIMALS
const MAX_UNIT = 1
const MIN_UNIT = 0
const HIGH_SURROGATE_MIN = 0xd800
const HIGH_SURROGATE_MAX = 0xdbff

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Trims to `max` UTF-16 units without leaving half of a surrogate pair at the end. */
export function trimText(text: string, max: number): string {
  if (text.length <= max) return text
  const last = text.charCodeAt(max - 1)
  const end = last >= HIGH_SURROGATE_MIN && last <= HIGH_SURROGATE_MAX ? max - 1 : max
  return text.slice(0, end)
}

const idSchema = z.string().min(1)
const unit = z.number().min(MIN_UNIT).max(MAX_UNIT)
const roundPoint = (v: number) => Math.round(v * POINT_SCALE) / POINT_SCALE
const pointSchema = z
  .looseObject({ x: unit, y: unit })
  .transform((p) => ({ ...p, x: roundPoint(p.x), y: roundPoint(p.y) }))

const strokeSchema = z.looseObject({
  id: idSchema,
  color: z.enum(BRUSH_COLORS),
  width: z.enum(BRUSH_WIDTHS),
  points: z.array(pointSchema).min(1).max(MAX_POINTS_PER_STROKE),
})

const postItSchema = z
  .looseObject({
    id: idSchema,
    x: z.number(),
    y: z.number(),
    w: z.number().positive(),
    h: z.number().positive(),
    text: z.string(),
    color: z.enum(POSTIT_COLORS),
  })
  .transform(
    (p): PostIt => ({
      ...p,
      x: clamp(p.x, MIN_UNIT, MAX_UNIT),
      y: clamp(p.y, MIN_UNIT, MAX_UNIT),
      w: clamp(p.w, MIN_POSTIT_SIZE, MAX_UNIT),
      h: clamp(p.h, MIN_POSTIT_SIZE, MAX_UNIT),
      text: trimText(p.text, MAX_POSTIT_TEXT),
    }),
  )

const hasUniqueIds = (list: { id: string }[]) => new Set(list.map((e) => e.id)).size === list.length

const documentSchema = z.looseObject({
  version: z.literal(1),
  strokes: z.array(strokeSchema).max(MAX_STROKES_PER_MONTH).refine(hasUniqueIds),
  postits: z.array(postItSchema).max(MAX_POSTITS_PER_MONTH).refine(hasUniqueIds),
})

export function validateStroke(value: unknown): Stroke | null {
  const parsed = strokeSchema.safeParse(value)
  return parsed.success ? (parsed.data as Stroke) : null
}

export function validatePostIt(value: unknown): PostIt | null {
  const parsed = postItSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function parseAnnotationsDocument(value: unknown): MonthAnnotations | null {
  const parsed = documentSchema.safeParse(value)
  if (!parsed.success) return null
  const { version: _version, ...rest } = parsed.data
  return rest as MonthAnnotations
}

/** Clamps the numeric geometry of a patch; null when any geometry value is not finite. */
export function clampPostItPatch(patch: Partial<PostIt>): Partial<PostIt> | null {
  const next: Partial<PostIt> = { ...patch }
  const ranges = { x: [MIN_UNIT, MAX_UNIT], y: [MIN_UNIT, MAX_UNIT], w: [MIN_POSTIT_SIZE, MAX_UNIT], h: [MIN_POSTIT_SIZE, MAX_UNIT] } as const
  for (const key of ['x', 'y', 'w', 'h'] as const) {
    const value = next[key]
    if (value === undefined) continue
    if (!Number.isFinite(value)) return null
    next[key] = clamp(value, ranges[key][0], ranges[key][1])
  }
  return next
}
