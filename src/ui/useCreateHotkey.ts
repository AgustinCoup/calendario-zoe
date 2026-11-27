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

/**
 * The guard shared by the bare-key shortcuts (N, 1-4): no modifier, not a repeat, not claimed by someone else,
 * not an IME key and not typed in a text field.
 */
export function isPlainHotkey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false
  return !(e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === IME_KEY_CODE || isTextTarget(e.target))
}

/** Calls `onPress` on a bare `N` outside text fields; disabled while a dialog is open. */
export function useCreateHotkey(onPress: () => void, isEnabled: boolean) {
  useEffect(() => {
    if (!isEnabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || !isPlainHotkey(e)) return
      e.preventDefault()
      onPress()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onPress, isEnabled])
}
