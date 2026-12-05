import { z } from 'zod'
import { DEFAULT_THEME, type ThemeName } from '../theme/themes'
import { patchPrefs, readPrefs } from './prefsDoc'

export type FontName = 'lora' | 'literata' | 'atkinson'

const DEFAULT_FONT: FontName = 'lora'
const themeSchema = z.enum(['forest', 'dark', 'blue'])
const fontSchema = z.enum(['lora', 'literata', 'atkinson'])

/** The saved theme; anything missing or invalid means forest. Never throws. */
export function loadTheme(storage?: Storage): ThemeName {
  const parsed = themeSchema.safeParse(readPrefs(storage).theme)
  return parsed.success ? parsed.data : DEFAULT_THEME
}

export function saveTheme(theme: ThemeName, storage?: Storage): void {
  patchPrefs({ theme }, storage)
}

/** The saved body font; anything missing or invalid means Lora. Never throws. */
export function loadFont(storage?: Storage): FontName {
  const parsed = fontSchema.safeParse(readPrefs(storage).font)
  return parsed.success ? parsed.data : DEFAULT_FONT
}

export function saveFont(font: FontName, storage?: Storage): void {
  patchPrefs({ font }, storage)
}

/** Mirrors the choice on `<html>`, where theme.css reads it (forest is the plain `:root`, so its attribute matches no block). */
export function applyAppearance(theme: ThemeName, font: FontName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme
  root.dataset.font = font
}
