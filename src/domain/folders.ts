import type { Folder, Item } from './types'
import { codePointCount, validateTitle } from './validateTitle'

export const GENERAL_FOLDER_ID = 'general'
export const GENERAL_FOLDER_NAME = 'General'
export const FOLDER_NAME_MAX_LENGTH = 40

/** Neutral parchment tone; reaches AA with the ink text (a test checks it against the real tokens). */
export const GENERAL_FOLDER: Folder = {
  id: GENERAL_FOLDER_ID,
  name: GENERAL_FOLDER_NAME,
  color: '#c2b28e',
  createdAt: 0,
}

/** The closed set of folder colours; each reaches 4.5:1 with the better of the ink and cream text tokens. */
export const FOLDER_PALETTE: readonly string[] = [
  '#9a3329', '#e8a06a', '#d9a23c', '#d6c45a', '#4d6e3a', '#8fc19a',
  '#27706e', '#8fb3e0', '#35629a', '#6b4a8c', '#c9a0dc', '#e59a9a',
]

/** What a screen reader says for each palette colour (the hex code means nothing aloud). */
export const FOLDER_COLOR_NAMES: Readonly<Record<string, string>> = {
  '#9a3329': 'Rojo teja',
  '#e8a06a': 'Naranja durazno',
  '#d9a23c': 'Ámbar',
  '#d6c45a': 'Amarillo mostaza',
  '#4d6e3a': 'Verde musgo',
  '#8fc19a': 'Verde menta',
  '#27706e': 'Verde azulado',
  '#8fb3e0': 'Azul cielo',
  '#35629a': 'Azul acero',
  '#6b4a8c': 'Violeta',
  '#c9a0dc': 'Lila',
  '#e59a9a': 'Rosa',
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

export const isValidFolderColor = (color: string): boolean => HEX_COLOR.test(color)

/** The cleaned name, or null when it is empty/invisible-only or longer than 40 code points. */
export function validateFolderName(raw: string): string | null {
  const result = validateTitle(raw)
  if (!result.ok || codePointCount(result.title) > FOLDER_NAME_MAX_LENGTH) return null
  return result.title
}

/** Names compare equal ignoring case and surrounding spaces. */
export const folderNameKey = (name: string): string => name.trim().toLowerCase()

/** The folders with General guaranteed to exist (injected first when missing). */
export const withGeneralFolder = (folders: readonly Folder[]): Folder[] =>
  folders.some((f) => f.id === GENERAL_FOLDER_ID) ? [...folders] : [GENERAL_FOLDER, ...folders]

/** Items whose folder does not exist move to General; the same array comes back when none needed it. */
export function adoptOrphans(items: Item[], folders: readonly Folder[]): Item[] {
  const known = new Set(folders.map((f) => f.id))
  if (items.every((i) => known.has(i.folderId))) return items
  return items.map((i) => (known.has(i.folderId) ? i : { ...i, folderId: GENERAL_FOLDER_ID }))
}
