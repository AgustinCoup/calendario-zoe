import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import { tokens, tokensFor } from '../test-utils/tokens'
import { CREAM_TEXT, INK_TEXT } from '../ui/contrast'
import { DEFAULT_THEME, THEMES, themedFolderColor } from './themes'

describe('THEMES.forest', () => {
  const forest = THEMES.forest
  it('equals the forest tokens', () => {
    expect(forest.parch).toBe(tokens.parch)
    expect(forest.empty).toBe(tokens.empty)
    expect(forest.dimTarget).toBe(tokens['forest-hi'])
    expect(forest.inkText).toBe('#1b140a')
    expect(forest.creamText).toBe('#fff8e6')
    expect(forest.general).toBe(GENERAL_FOLDER.color)
  })

  it('is the default and its text colours are the contrast constants', () => {
    expect(DEFAULT_THEME).toBe('forest')
    expect(INK_TEXT).toBe(forest.inkText)
    expect(CREAM_TEXT).toBe(forest.creamText)
  })

  it('maps every palette colour to itself', () => {
    expect(Object.keys(forest.palette).sort()).toEqual([...FOLDER_PALETTE].sort())
    for (const c of FOLDER_PALETTE) expect(forest.palette[c]).toBe(c)
  })
})

describe('themedFolderColor', () => {
  it('is the identity on forest for palette colours and General', () => {
    for (const c of [...FOLDER_PALETTE, GENERAL_FOLDER.color]) expect(themedFolderColor(c, THEMES.forest)).toBe(c)
  })
  it('passes a free colour through', () => {
    expect(themedFolderColor('#123456', THEMES.forest)).toBe('#123456')
  })
  it('swaps palette and General for the theme variant', () => {
    const fake = { ...THEMES.forest, general: '#111111', palette: { ...THEMES.forest.palette, [FOLDER_PALETTE[0]]: '#222222' } }
    expect(themedFolderColor(FOLDER_PALETTE[0], fake)).toBe('#222222')
    expect(themedFolderColor(GENERAL_FOLDER.color, fake)).toBe('#111111')
    expect(themedFolderColor('#123456', fake)).toBe('#123456')
  })
})

describe('tokensFor', () => {
  it('forest is the :root set, and every theme has at least those tokens', () => {
    expect(tokensFor('forest')).toEqual(tokens)
    for (const name of ['dark', 'blue'] as const) {
      for (const key of Object.keys(tokens)) expect(tokensFor(name)[key], `${name} --${key}`).toBeDefined()
    }
  })
})
