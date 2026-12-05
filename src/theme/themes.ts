import { PARCHMENT } from '../domain/colorMix'
import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'

export type ThemeName = 'forest' | 'dark' | 'blue'

/** The colours the TypeScript colour maths needs; everything else is a CSS token in theme.css (a test keeps both equal). */
export interface ThemeColors {
  /** Which theme this is (a component that cannot read CSS variables, such as a data-URI cursor, picks its colours by it). */
  name: ThemeName
  /** Plain parchment: a day with no pending tasks (`--parch`). */
  parch: string
  /** A day with no tasks at all (`--empty`). */
  empty: string
  /** Off-month cells fade toward this (`--forest-hi`). */
  dimTarget: string
  /** The finished-task surface (`--done`); its text is chosen by contrast. */
  done: string
  /** The dark text choice (`--ink-text`); `textColorOn` picks it or `creamText`, whichever contrasts more. */
  inkText: string
  /** The light text choice (`--cream-text`). */
  creamText: string
  /** The General folder colour in this theme. */
  general: string
  /** Each `FOLDER_PALETTE` hex mapped to its themed hex. */
  palette: Readonly<Record<string, string>>
}

const freeze = (theme: ThemeColors): ThemeColors => Object.freeze({ ...theme, palette: Object.freeze({ ...theme.palette }) })

/** `PARCHMENT` stays in the domain module (domain must not depend on the UI); a test keeps it equal to `--parch`. */
const FOREST = freeze({
  name: 'forest',
  parch: PARCHMENT,
  empty: '#d3c59f',
  dimTarget: '#4a6a40',
  done: '#cdbd91',
  inkText: '#1b140a',
  creamText: '#fff8e6',
  general: GENERAL_FOLDER.color,
  palette: Object.fromEntries(FOLDER_PALETTE.map((c) => [c, c])),
})

/**
 * Warm charcoal cells, near-black green backdrop, cream text. Palette: the same OKLab hue as forest; the light colours
 * a little darker and greyer (L 0.72, chroma x0.88) so they glow less on charcoal, the dark ones at L 0.50 (chroma
 * x0.95) so the cream text keeps AA on them.
 */
const DARK = freeze({
  name: 'dark',
  parch: '#2e2a24',
  empty: '#25221d',
  dimTarget: '#1d281b',
  done: '#3d3830',
  inkText: '#17120b',
  creamText: '#f3e8cf',
  general: '#968b78',
  palette: {
    '#9a3329': '#a13f34', '#e8a06a': '#d39566', '#d9a23c': '#cb9c47', '#d6c45a': '#b5a64c',
    '#4d6e3a': '#4e6e3d', '#8fc19a': '#86b18f', '#27706e': '#2c6f6d', '#8fb3e0': '#88a7ce',
    '#35629a': '#3a659a', '#6b4a8c': '#725292', '#c9a0dc': '#b895c9', '#e59a9a': '#d29191',
  },
})

/**
 * Pale greyish-blue cells, slate-blue backdrop, dark blue ink. Palette: the same OKLab hue as forest, a touch greyer
 * (chroma x0.92 dark, x0.9 light), the dark colours slightly deeper (L 0.47), the light ones slightly lighter (L 0.775).
 */
const BLUE = freeze({
  name: 'blue',
  parch: '#dbe3ea',
  empty: '#cdd7e0',
  dimTarget: '#3a4f66',
  done: '#bcc8d3',
  inkText: '#14213a',
  creamText: '#f4f8fc',
  general: '#9fb4c6',
  palette: {
    '#9a3329': '#95382e', '#e8a06a': '#e7a676', '#d9a23c': '#dead56', '#d6c45a': '#c7b75b',
    '#4d6e3a': '#476536', '#8fc19a': '#96c3a0', '#27706e': '#256665', '#8fb3e0': '#98b9e1',
    '#35629a': '#335c8f', '#6b4a8c': '#694b87', '#c9a0dc': '#cba6dc', '#e59a9a': '#e5a1a1',
  },
})

export const THEMES: Readonly<Record<ThemeName, ThemeColors>> = Object.freeze({ forest: FOREST, dark: DARK, blue: BLUE })

export const DEFAULT_THEME: ThemeName = 'forest'

/**
 * The themed variant of a palette colour or of General (stored hexes may be upper case); any other colour (a free hex)
 * comes back unchanged.
 */
export function themedFolderColor(color: string, theme: ThemeColors): string {
  const key = color.toLowerCase()
  if (key === GENERAL_FOLDER.color) return theme.general
  return theme.palette[key] ?? color
}
