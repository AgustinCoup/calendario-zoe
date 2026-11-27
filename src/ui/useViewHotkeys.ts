import { useEffect } from 'react'
import type { ViewMode } from '../prefs/viewPref'
import { isPlainHotkey } from './useCreateHotkey'

/** The bare keys 1-4 and the view each one opens (the order of the switcher). */
export const VIEW_HOTKEYS: Readonly<Record<string, ViewMode>> = { '1': 'month', '2': 'weeks1', '3': 'weeks2', '4': 'weeks3' }

/** Selects a view on a bare 1-4, with the same guard as `N`; `isEnabled` is false while any layer or mode is up. */
export function useViewHotkeys(onSelect: (view: ViewMode) => void, isEnabled: boolean) {
  useEffect(() => {
    if (!isEnabled) return
    const onKey = (e: KeyboardEvent) => {
      const view = VIEW_HOTKEYS[e.key]
      if (!view || !isPlainHotkey(e)) return
      e.preventDefault()
      onSelect(view)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onSelect, isEnabled])
}
