import { createContext, useContext } from 'react'
import { DEFAULT_THEME, THEMES, type ThemeColors } from './themes'

/** The colours of the active theme; the default is forest so isolated components still have a palette. */
export const ThemeContext = createContext<ThemeColors>(THEMES[DEFAULT_THEME])

export const useThemeColors = (): ThemeColors => useContext(ThemeContext)
