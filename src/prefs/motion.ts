import { z } from 'zod'
import { lazyStorage, readRaw, writeRaw } from '../storage/safeStorage'

/**
 * The animation switch: follow the system's "reduce motion" setting, force animations on, or force them off.
 * The single source of truth at run time is `<html data-motion>`, which the stylesheet (motion.css) also reads,
 * so CSS and script can never disagree.
 */
export type MotionPref = 'system' | 'on' | 'off'

export const MOTION_PREFS_KEY = 'calendario-zoe:prefs:v1'
const DEFAULT_PREF: MotionPref = 'system'
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'
const CYCLE: readonly MotionPref[] = ['system', 'on', 'off']

const prefsSchema = z.object({
  version: z.literal(1),
  motion: z.enum(['system', 'on', 'off']),
})

/** The saved choice; anything missing, unreadable, invalid or blocked by the browser means "follow the system". Never throws. */
export function loadMotionPref(storage?: Storage): MotionPref {
  const read = readRaw(lazyStorage(storage), MOTION_PREFS_KEY)
  if (read.status !== 'raw') return DEFAULT_PREF
  try {
    const parsed = prefsSchema.safeParse(JSON.parse(read.raw))
    return parsed.success ? parsed.data.motion : DEFAULT_PREF
  } catch {
    return DEFAULT_PREF
  }
}

/** Best effort: a browser that cannot store simply forgets the choice (the app falls back to the system on reload). */
export function saveMotionPref(pref: MotionPref, storage?: Storage): void {
  writeRaw(lazyStorage(storage), MOTION_PREFS_KEY, JSON.stringify({ version: 1, motion: pref }))
}

export const nextMotionPref = (pref: MotionPref): MotionPref => CYCLE[(CYCLE.indexOf(pref) + 1) % CYCLE.length]

/** Mirrors the choice on <html>, where both the stylesheet and `prefersReducedMotion` look for it. */
export function applyMotionPref(pref: MotionPref): void {
  document.documentElement.dataset.motion = pref
}

/** The choice now in force (what the attribute says; the system's when it was never set). */
export function currentMotionPref(): MotionPref {
  const value = document.documentElement.dataset.motion
  return value === 'on' || value === 'off' ? value : DEFAULT_PREF
}

/** Loads the saved choice and applies it; call once before the first render. */
export function initMotionPref(storage?: Storage): MotionPref {
  const pref = loadMotionPref(storage)
  applyMotionPref(pref)
  return pref
}

/** True when animations must be skipped: forced off, or the system asks for less motion and it was not forced on. */
export function prefersReducedMotion(): boolean {
  const pref = currentMotionPref()
  if (pref !== 'system') return pref === 'off'
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCE_QUERY).matches
}
