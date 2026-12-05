// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fakeStorage } from '../test-utils/fakeStorage'
import { PREFS_KEY } from './prefsDoc'
import { applyAppearance, loadFont, loadTheme, saveFont, saveTheme } from './appearancePref'
import { loadViewPref, saveViewPref } from './viewPref'

describe('theme pref', () => {
  it('defaults to forest on absence', () => {
    expect(loadTheme(fakeStorage())).toBe('forest')
  })

  it.each(['forest', 'dark', 'blue'] as const)('round-trips %s', (theme) => {
    const storage = fakeStorage()
    saveTheme(theme, storage)
    expect(loadTheme(storage)).toBe(theme)
  })

  it.each([42, 'purple', null, '', ['dark']])('falls back to forest on the invalid value %j', (bad) => {
    const storage = fakeStorage()
    storage.setItem(PREFS_KEY, JSON.stringify({ version: 1, theme: bad }))
    expect(loadTheme(storage)).toBe('forest')
  })

  it('never throws on corrupt JSON or a storage that refuses', () => {
    const corrupt = fakeStorage()
    corrupt.setItem(PREFS_KEY, '{nope')
    expect(loadTheme(corrupt)).toBe('forest')
    const blocked = fakeStorage({ getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } })
    expect(loadTheme(blocked)).toBe('forest')
    expect(() => saveTheme('dark', blocked)).not.toThrow()
  })

  it('keeps the other preferences and unknown fields of the same document', () => {
    const storage = fakeStorage()
    storage.setItem(PREFS_KEY, JSON.stringify({ version: 1, future: { a: 1 } }))
    saveViewPref('weeks2', storage)
    saveTheme('blue', storage)
    saveFont('atkinson', storage)
    expect(loadViewPref(storage)).toBe('weeks2')
    expect(JSON.parse(storage.getItem(PREFS_KEY) as string).future).toEqual({ a: 1 })
    expect(loadTheme(storage)).toBe('blue')
    expect(loadFont(storage)).toBe('atkinson')
  })
})

describe('font pref', () => {
  it('defaults to lora', () => {
    expect(loadFont(fakeStorage())).toBe('lora')
  })

  it.each(['lora', 'literata', 'atkinson'] as const)('round-trips %s', (font) => {
    const storage = fakeStorage()
    saveFont(font, storage)
    expect(loadFont(storage)).toBe(font)
  })

  it('falls back to lora on an invalid value and does not touch the theme', () => {
    const storage = fakeStorage()
    storage.setItem(PREFS_KEY, JSON.stringify({ version: 1, font: 'comic', theme: 'dark' }))
    expect(loadFont(storage)).toBe('lora')
    expect(loadTheme(storage)).toBe('dark')
  })
})

describe('applyAppearance', () => {
  it('sets data-theme and data-font on the given root', () => {
    const root = document.createElement('div')
    applyAppearance('dark', 'literata', root)
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.font).toBe('literata')
    applyAppearance('forest', 'lora', root)
    expect(root.dataset.theme).toBe('forest')
    expect(root.dataset.font).toBe('lora')
  })

  it('defaults to the document element', () => {
    applyAppearance('blue', 'atkinson')
    expect(document.documentElement.dataset.theme).toBe('blue')
    applyAppearance('forest', 'lora')
  })
})

describe('main.tsx', () => {
  it('applies the saved appearance before the first render, so no forest flash', () => {
    const main = readFileSync('src/main.tsx', 'utf8') as string
    const applied = main.indexOf('applyAppearance(loadTheme(), loadFont())')
    expect(applied).toBeGreaterThan(-1)
    expect(applied).toBeLessThan(main.indexOf('createRoot('))
  })
})
