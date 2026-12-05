import { z } from 'zod'
import { patchPrefs, readPrefs } from './prefsDoc'

export type ViewMode = 'month' | 'weeks1' | 'weeks2' | 'weeks3'
export type TimelineRangeName = 'day' | 'full' | 'work'
/** Fixed: the preset, whole. Fit: the hours the visible timed tasks need (spec §6.5). */
export type TimelineFit = 'fixed' | 'fit'

const DEFAULT_VIEW: ViewMode = 'month'
const DEFAULT_RANGE: TimelineRangeName = 'day'
const DEFAULT_FIT: TimelineFit = 'fixed'
const viewSchema = z.enum(['month', 'weeks1', 'weeks2', 'weeks3'])
const rangeSchema = z.enum(['day', 'full', 'work'])
const fitSchema = z.enum(['fixed', 'fit'])

/** The last view used; anything missing or invalid means the month. Never throws. */
export function loadViewPref(storage?: Storage): ViewMode {
  const parsed = viewSchema.safeParse(readPrefs(storage).view)
  return parsed.success ? parsed.data : DEFAULT_VIEW
}

export function saveViewPref(view: ViewMode, storage?: Storage): void {
  patchPrefs({ view }, storage)
}

/** `day` = 06:00-24:00, `full` = 00:00-24:00, `work` = 08:00-20:00. */
export function loadTimelineRange(storage?: Storage): TimelineRangeName {
  const parsed = rangeSchema.safeParse(readPrefs(storage).timelineRange)
  return parsed.success ? parsed.data : DEFAULT_RANGE
}

export function saveTimelineRange(range: TimelineRangeName, storage?: Storage): void {
  patchPrefs({ timelineRange: range }, storage)
}

/** Fixed unless Fit was chosen; anything missing or invalid means Fixed. Never throws. */
export function loadTimelineFit(storage?: Storage): TimelineFit {
  const parsed = fitSchema.safeParse(readPrefs(storage).timelineFit)
  return parsed.success ? parsed.data : DEFAULT_FIT
}

export function saveTimelineFit(fit: TimelineFit, storage?: Storage): void {
  patchPrefs({ timelineFit: fit }, storage)
}
