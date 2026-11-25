import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { contrastRatio } from './contrast'
import { CREAM_TEXT, INK_TEXT } from './heatColors'
import { folderColorOf, folderSurface, textColorOn } from './folderColors'

const folders: Folder[] = [GENERAL_FOLDER, { id: 'f1', name: 'Casa', color: '#27706e', createdAt: 1 }]
const item = (folderId: string): Item => ({
  id: 'a', title: 'T', date: null, folderId, done: false, createdAt: 1,
})

describe('folderColorOf', () => {
  it('is the colour of the task folder', () => {
    expect(folderColorOf(item('f1'), folders)).toBe('#27706e')
    expect(folderColorOf(item('general'), folders)).toBe(GENERAL_FOLDER.color)
  })
  it('falls back to the General tone when the folder is unknown', () => {
    expect(folderColorOf(item('gone'), folders)).toBe(GENERAL_FOLDER.color)
    expect(folderColorOf(item('f1'), [])).toBe(GENERAL_FOLDER.color)
  })
})

describe('textColorOn', () => {
  it('chooses ink on light colours and cream on dark ones', () => {
    expect(textColorOn('#ffffff')).toBe(INK_TEXT)
    expect(textColorOn('#000000')).toBe(CREAM_TEXT)
  })
  it.each([...FOLDER_PALETTE, GENERAL_FOLDER.color, '#808080', '#ff00ff', '#00aa00'])(
    'picks the better of the two for %s',
    (color) => {
      const chosen = contrastRatio(textColorOn(color), color)
      expect(chosen).toBeGreaterThanOrEqual(Math.max(contrastRatio(INK_TEXT, color), contrastRatio(CREAM_TEXT, color)))
    },
  )
  it.each(FOLDER_PALETTE)('reaches AA on the palette colour %s', (color) => {
    expect(contrastRatio(textColorOn(color), color)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('folderSurface', () => {
  it('is the folder colour with its AA text', () => {
    expect(folderSurface(item('f1'), folders)).toEqual({ background: '#27706e', color: textColorOn('#27706e') })
  })
})

describe('textColorOn fallback for colours where neither ink nor cream reaches AA', () => {
  it.each(['#808080', '#00aa00', '#ffffff', '#000000', '#ffff00', '#0000ff', '#787878', '#7a7a7a', '#888888'])(
    'reaches 4.5:1 on %s',
    (color) => {
      expect(contrastRatio(textColorOn(color), color)).toBeGreaterThanOrEqual(4.5)
    },
  )
  it('uses pure black or white only when ink and cream both fall short', () => {
    for (const gray of ['#787878', '#7a7a7a']) expect(['#000000', '#ffffff']).toContain(textColorOn(gray))
    expect(textColorOn('#e2d4ad')).toBe(INK_TEXT)
  })
})
