import {
  GENERAL_FOLDER_ID, folderNameKey, isValidFolderColor, validateFolderName,
} from '../domain/folders'
import type { Folder, ItemsState } from '../domain/types'

export type FolderPatch = { name?: string; color?: string }

export type FolderAction =
  | { type: 'addFolder'; folder: Folder }
  | { type: 'updateFolder'; id: string; patch: FolderPatch }
  /** `move` sends the folder's tasks to General (dates and order kept); `remove` deletes them with it. */
  | { type: 'deleteFolder'; id: string; mode: 'move' | 'remove' }

const isNameTaken = (folders: readonly Folder[], name: string, exceptId?: string): boolean =>
  folders.some((f) => f.id !== exceptId && folderNameKey(f.name) === folderNameKey(name))

/** Invalid or duplicate input returns the same state: the UI reports the error, the data never changes. */
export function addFolder(state: ItemsState, folder: Folder): ItemsState {
  const name = validateFolderName(folder.name)
  if (name === null || !isValidFolderColor(folder.color)) return state
  if (state.folders.some((f) => f.id === folder.id) || isNameTaken(state.folders, name)) return state
  return { ...state, folders: [...state.folders, { ...folder, name }] }
}

/** The valid half of a patch is applied; General keeps its name. */
export function updateFolder(state: ItemsState, id: string, patch: FolderPatch): ItemsState {
  const current = state.folders.find((f) => f.id === id)
  if (!current) return state
  const name = id === GENERAL_FOLDER_ID || patch.name === undefined ? null : validateFolderName(patch.name)
  const color = patch.color !== undefined && isValidFolderColor(patch.color) ? patch.color : null
  const change: Partial<Folder> = {
    ...(name !== null && name !== current.name && !isNameTaken(state.folders, name, id) ? { name } : {}),
    ...(color !== null && color !== current.color ? { color } : {}),
  }
  if (Object.keys(change).length === 0) return state
  return { ...state, folders: state.folders.map((f) => (f.id === id ? { ...f, ...change } : f)) }
}

export function deleteFolder(state: ItemsState, id: string, mode: 'move' | 'remove'): ItemsState {
  if (id === GENERAL_FOLDER_ID || !state.folders.some((f) => f.id === id)) return state
  const folders = state.folders.filter((f) => f.id !== id)
  if (mode === 'remove') return { folders, items: state.items.filter((i) => i.folderId !== id) }
  return {
    folders,
    items: state.items.map((i) => (i.folderId === id ? { ...i, folderId: GENERAL_FOLDER_ID } : i)),
  }
}
