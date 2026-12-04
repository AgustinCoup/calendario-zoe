import { PARCHMENT } from '../domain/colorMix'
import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'

export type ThemeName = 'forest' | 'dark' | 'blue'

/** The colours the TypeScript colour maths needs; everything else is a CSS token in theme.css. */
export interface ThemeColors {
  /** Plain parchment: a day with no pending tasks (`--parch`). */
  parch: string
  /** A day with no tasks at all (`--empty`). */
  empty: string
  /** Off-month cells fade toward this (`--forest-hi`). */
  dimTarget: string
  inkText: string
  creamText: string
  /** The General folder colour in this theme. */
  general: string
  /** Each `FOLDER_PALETTE` hex mapped to its themed hex. */
  palette: Readonly<Record<string, string>>
}

/** `PARCHMENT` stays in the domain module (domain must not depend on the UI); a test keeps it equal to `--parch`. */
const FOREST: ThemeColors = {
  parch: PARCHMENT,
  empty: '#d3c59f',
  dimTarget: '#4a6a40',
  inkText: '#1b140a',
  creamText: '#fff8e6',
  general: GENERAL_FOLDER.color,
  palette: Object.fromEntries(FOLDER_PALETTE.map((c) => [c, c])),
}

/** `dark` and `blue` are copies of forest until their own values arrive. */
export const THEMES: Readonly<Record<ThemeName, ThemeColors>> = { forest: FOREST, dark: FOREST, blue: FOREST }

export const DEFAULT_THEME: ThemeName = 'forest'

/** The themed variant of a palette colour or of General; any other colour (a free hex) comes back unchanged. */
export function themedFolderColor(color: string, theme: ThemeColors): string {
  if (color === GENERAL_FOLDER.color) return theme.general
  return theme.palette[color] ?? color
}
