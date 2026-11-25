import { createContext, useContext } from 'react'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder } from '../domain/types'

/** The folders of the document; the default is General alone so isolated components still have a colour. */
export const FoldersContext = createContext<readonly Folder[]>([GENERAL_FOLDER])

export const useFolders = (): readonly Folder[] => useContext(FoldersContext)
