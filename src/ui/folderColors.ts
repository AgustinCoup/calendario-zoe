import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { THEMES, themedFolderColor, type ThemeColors } from '../theme/themes'
import { textColorOn } from './contrast'

/** The colour of the task's folder in the theme; a task whose folder is missing shows the General tone. */
export function folderColorOf(item: Pick<Item, 'folderId'>, folders: readonly Folder[], theme: ThemeColors = THEMES.forest): string {
  return themedFolderColor((folders.find((f) => f.id === item.folderId) ?? GENERAL_FOLDER).color, theme)
}

export { textColorOn }

export interface Surface {
  background: string
  color: string
}

/** Fill and text of a pending task: its folder colour with the better text colour. */
export function folderSurface(item: Pick<Item, 'folderId'>, folders: readonly Folder[], theme: ThemeColors = THEMES.forest): Surface {
  const background = folderColorOf(item, folders, theme)
  return { background, color: textColorOn(background, theme) }
}

/** The text on the theme's finished surface: ink on forest's muted parchment, cream on the dark theme's charcoal. */
const doneText = (theme: ThemeColors): string => textColorOn(theme.done, theme)

/** Finished tasks and chips: the muted `--done` surface with its AA text (tested); the folder colour stays as a left stripe. */
export const doneSurface = (theme: ThemeColors = THEMES.forest): Surface => ({ background: 'var(--done)', color: doneText(theme) })
export const DONE_SURFACE: Surface = doneSurface()
export const DONE_STRIPE_WIDTH = '4px'
/** A 1px text-coloured line between the stripe and the surface keeps the stripe visible (a light folder colour on parchment is faint). */
export const doneStripeEdge = (theme: ThemeColors = THEMES.forest): string => `inset 1px 0 0 ${doneText(theme)}, 0 1px 2px var(--shade-5)`
export const DONE_STRIPE_EDGE = doneStripeEdge()

/** The inline style of a task element: its folder surface, or the muted done surface with the folder stripe. */
export function taskStyle(item: Pick<Item, 'folderId' | 'done'>, folders: readonly Folder[], theme: ThemeColors = THEMES.forest) {
  const surface = folderSurface(item, folders, theme)
  if (!item.done) return surface
  return { ...doneSurface(theme), borderLeft: `${DONE_STRIPE_WIDTH} solid ${surface.background}` }
}
