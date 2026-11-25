import { useCallback, useEffect, useState } from 'react'
import type { Folder, Item } from '../domain/types'

/** The tasks of one folder, or the same array when no filter is active. */
export function filterByFolder(items: Item[], folderId: string | null): Item[] {
  return folderId === null ? items : items.filter((i) => i.folderId === folderId)
}

/**
 * The folder the calendar is filtered to. It clears itself when that folder stops existing
 * (deleted here or by another tab), and never comes back on its own.
 */
export function useFolderFilter(folders: readonly Folder[]) {
  const [selected, setSelected] = useState<string | null>(null)
  const activeFolderId = selected !== null && folders.some((f) => f.id === selected) ? selected : null

  useEffect(() => {
    if (selected !== null && activeFolderId === null) setSelected(null)
  }, [selected, activeFolderId])

  const setFilter = useCallback((id: string | null) => setSelected(id), [])
  return { activeFolderId, setFilter }
}
