import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { contrastRatio } from './contrast'
import { CREAM_TEXT, INK_TEXT } from './heatColors'

/** The colour of the task's folder; a task whose folder is missing shows the General tone. */
export function folderColorOf(item: Pick<Item, 'folderId'>, folders: readonly Folder[]): string {
  return (folders.find((f) => f.id === item.folderId) ?? GENERAL_FOLDER).color
}

/** Ink or cream text, whichever contrasts more with `background` (a free colour may reach neither AA). */
export const textColorOn = (background: string): string =>
  contrastRatio(INK_TEXT, background) >= contrastRatio(CREAM_TEXT, background) ? INK_TEXT : CREAM_TEXT

export interface Surface {
  background: string
  color: string
}

/** Fill and text of a pending task: its folder colour with the better text colour. */
export function folderSurface(item: Pick<Item, 'folderId'>, folders: readonly Folder[]): Surface {
  const background = folderColorOf(item, folders)
  return { background, color: textColorOn(background) }
}

/** Finished tasks and chips: muted parchment with ink text (AA, tested); the folder colour stays as a left stripe. */
export const DONE_SURFACE: Surface = { background: 'var(--done)', color: INK_TEXT }
export const DONE_STRIPE_WIDTH = '4px'
/** A 1px ink line between the stripe and the surface keeps the stripe visible (a light folder colour on parchment is faint). */
export const DONE_STRIPE_EDGE = `inset 1px 0 0 ${INK_TEXT}, 0 1px 2px #0005`

/** The inline style of a task element: its folder surface, or the muted done surface with the folder stripe. */
export function taskStyle(item: Pick<Item, 'folderId' | 'done'>, folders: readonly Folder[]) {
  const surface = folderSurface(item, folders)
  if (!item.done) return surface
  return { ...DONE_SURFACE, borderLeft: `${DONE_STRIPE_WIDTH} solid ${surface.background}` }
}
