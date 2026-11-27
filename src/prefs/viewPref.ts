import { z } from 'zod'
import { patchPrefs, readPrefs } from './prefsDoc'

export type ViewMode = 'month' | 'weeks1' | 'weeks2' | 'weeks3'
export type TimelineRangeName = 'day' | 'full'

const DEFAULT_VIEW: ViewMode = 'month'
const DEFAULT_RANGE: TimelineRangeName = 'day'
const viewSchema = z.enum(['month', 'weeks1', 'weeks2', 'weeks3'])
const rangeSchema = z.enum(['day', 'full'])

/** The last view used; anything missing or invalid means the month. Never throws. */
export function loadViewPref(storage?: Storage): ViewMode {
  const parsed = viewSchema.safeParse(readPrefs(storage).view)
  return parsed.success ? parsed.data : DEFAULT_VIEW
}

export function saveViewPref(view: ViewMode, storage?: Storage): void {
  patchPrefs({ view }, storage)
}

/** `day` = 06:00-24:00, `full` = 00:00-24:00. */
export function loadTimelineRange(storage?: Storage): TimelineRangeName {
  const parsed = rangeSchema.safeParse(readPrefs(storage).timelineRange)
  return parsed.success ? parsed.data : DEFAULT_RANGE
}

export function saveTimelineRange(range: TimelineRangeName, storage?: Storage): void {
  patchPrefs({ timelineRange: range }, storage)
}
