import { useCallback, useEffect, useRef, useState } from 'react'
import { applyAppearance, loadFont, loadTheme, saveFont, saveTheme, type FontName } from '../prefs/appearancePref'
import type { ThemeName } from '../theme/themes'
import { withViewTransition } from './viewTransition'

interface Options {
  /** A form, popover, day panel, drag or the brush strip is active: Esc is theirs, and annotate mode closes the panel. */
  isBusy: boolean
  isAnnotating: boolean
}

/**
 * The chosen theme and font (saved and mirrored on `<html>` as they change) and the open state of the appearance
 * panel. The panel is the lowest layer: its Esc works from anywhere only while nothing above it is open.
 */
export function useAppearance({ isBusy, isAnnotating }: Options) {
  // `theme` is the one applied (it lands inside the cross-fade); `chosenTheme` is the choice, shown at once by the panel.
  const [theme, setThemeState] = useState<ThemeName>(loadTheme)
  const [chosenTheme, setChosenTheme] = useState<ThemeName>(theme)
  const [font, setFontState] = useState<FontName>(loadFont)
  const [isOpen, setIsOpen] = useState(false)
  const busyRef = useRef(isBusy)
  busyRef.current = isBusy

  const setTheme = useCallback((next: ThemeName) => {
    saveTheme(next)
    setChosenTheme(next)
    // The colours cross-fade (a whole-page fade: nothing about the layout moves).
    withViewTransition(() => setThemeState(next), 'theme')
  }, [])
  const setFont = useCallback((next: FontName) => {
    saveFont(next)
    setFontState(next)
  }, [])
  const toggle = useCallback(() => setIsOpen((o) => !o), [])
  const close = useCallback(() => setIsOpen(false), [])

  useEffect(() => applyAppearance(theme, font), [theme, font])
  // The brush strip owns the bar while annotating.
  useEffect(() => {
    if (isAnnotating) setIsOpen(false)
  }, [isAnnotating])
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) setIsOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen])

  return { theme, chosenTheme, font, setTheme, setFont, isOpen, toggle, close }
}
