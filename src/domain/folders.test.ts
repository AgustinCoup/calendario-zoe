import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../ui/contrast'
import { tokens } from '../test-utils/tokens'
import {
  FOLDER_COLOR_NAMES, FOLDER_PALETTE, GENERAL_FOLDER, GENERAL_FOLDER_ID, isValidFolderColor, validateFolderName,
} from './folders'

const MIN_TEXT_CONTRAST = 4.5
const bestTextContrast = (color: string) =>
  Math.max(contrastRatio(tokens.ink, color), contrastRatio(tokens.cream, color))

describe('GENERAL_FOLDER', () => {
  it('is the fixed general folder with a valid colour', () => {
    expect(GENERAL_FOLDER_ID).toBe('general')
    expect(GENERAL_FOLDER).toMatchObject({ id: 'general', name: 'General' })
    expect(isValidFolderColor(GENERAL_FOLDER.color)).toBe(true)
  })

  it('has a colour that reaches AA with the ink or the cream text', () => {
    expect(bestTextContrast(GENERAL_FOLDER.color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})

describe('FOLDER_PALETTE', () => {
  it('holds 12 distinct valid colours, none equal to the general one', () => {
    expect(FOLDER_PALETTE).toHaveLength(12)
    expect(new Set(FOLDER_PALETTE.map((c) => c.toLowerCase())).size).toBe(12)
    expect(FOLDER_PALETTE.every(isValidFolderColor)).toBe(true)
    expect(FOLDER_PALETTE).not.toContain(GENERAL_FOLDER.color)
  })

  it.each(FOLDER_PALETTE.map((c) => [c]))('%s reaches 4.5:1 with the better of the ink and cream tokens', (color) => {
    expect(bestTextContrast(color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})

describe('FOLDER_COLOR_NAMES', () => {
  it('names every palette colour with a distinct Spanish name, and only those', () => {
    const names = FOLDER_PALETTE.map((c) => FOLDER_COLOR_NAMES[c])
    expect(names.every((n) => typeof n === 'string' && n.length > 0)).toBe(true)
    expect(new Set(names).size).toBe(FOLDER_PALETTE.length)
    expect(Object.keys(FOLDER_COLOR_NAMES).sort()).toEqual([...FOLDER_PALETTE].sort())
  })
})

describe('isValidFolderColor', () => {
  it.each(['#a1b2c3', '#A1B2C3', '#000000'])('accepts %s', (c) => expect(isValidFolderColor(c)).toBe(true))
  it.each(['', 'a1b2c3', '#abc', '#a1b2c3d', '#gggggg', 'red', ' #a1b2c3', 'rgb(0,0,0)'])('rejects %j', (c) =>
    expect(isValidFolderColor(c)).toBe(false))
})

describe('validateFolderName', () => {
  it('returns the cleaned name', () => {
    expect(validateFolderName('  Trabajo   diario ')).toBe('Trabajo diario')
  })

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['invisible only', '​‎⁠﻿'],
    ['control only', '\t\n'],
  ])('rejects %s', (_n, raw) => expect(validateFolderName(raw)).toBeNull())

  it('accepts 40 code points and rejects 41', () => {
    expect(validateFolderName('a'.repeat(40))).toBe('a'.repeat(40))
    expect(validateFolderName('a'.repeat(41))).toBeNull()
    expect(validateFolderName('😀'.repeat(40))).toBe('😀'.repeat(40))
    expect(validateFolderName('😀'.repeat(41))).toBeNull()
  })

  it('strips invisible characters inside the name', () => {
    expect(validateFolderName('Ca​sa')).toBe('Casa')
  })
})
