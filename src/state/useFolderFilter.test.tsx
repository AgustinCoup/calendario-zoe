import { act, renderHook } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { filterByFolder, useFolderFilter } from './useFolderFilter'

const work: Folder = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const item = (id: string, folderId: string): Item => ({ id, title: id, date: null, folderId, done: false, createdAt: 1 })

describe('useFolderFilter', () => {
  it('starts without a filter', () => {
    const { result } = renderHook(() => useFolderFilter([GENERAL_FOLDER, work]))
    expect(result.current.activeFolderId).toBeNull()
  })

  it('sets and clears the filter', () => {
    const { result } = renderHook(() => useFolderFilter([GENERAL_FOLDER, work]))
    act(() => result.current.setFilter('work'))
    expect(result.current.activeFolderId).toBe('work')
    act(() => result.current.setFilter(null))
    expect(result.current.activeFolderId).toBeNull()
  })

  it('clears itself when the filtered folder is deleted and does not come back', () => {
    const { result, rerender } = renderHook(({ folders }) => useFolderFilter(folders), {
      initialProps: { folders: [GENERAL_FOLDER, work] },
    })
    act(() => result.current.setFilter('work'))
    rerender({ folders: [GENERAL_FOLDER] })
    expect(result.current.activeFolderId).toBeNull()
    rerender({ folders: [GENERAL_FOLDER, work] })
    expect(result.current.activeFolderId).toBeNull()
  })

  it('ignores a filter for a folder that does not exist', () => {
    const { result } = renderHook(() => useFolderFilter([GENERAL_FOLDER]))
    act(() => result.current.setFilter('ghost'))
    expect(result.current.activeFolderId).toBeNull()
  })
})

describe('filterByFolder', () => {
  const items = [item('a', 'general'), item('b', 'work')]
  it('returns the same array without a filter', () => {
    expect(filterByFolder(items, null)).toBe(items)
  })
  it('keeps only the tasks of the folder', () => {
    expect(filterByFolder(items, 'work').map((i) => i.id)).toEqual(['b'])
  })
})
