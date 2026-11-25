import { useEffect } from 'react'

/** keyCode of a key event owned by an IME (Safari reports isComposing=false on some of them). */
const IME_KEY_CODE = 229
const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    TEXT_TAGS.has(target.tagName) ||
    target.isContentEditable ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  )
}

/** Calls `onPress` on a bare `N` outside text fields; disabled while a dialog is open. */
export function useCreateHotkey(onPress: () => void, isEnabled: boolean) {
  useEffect(() => {
    if (!isEnabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === IME_KEY_CODE || isTextTarget(e.target)) return
      e.preventDefault()
      onPress()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onPress, isEnabled])
}
