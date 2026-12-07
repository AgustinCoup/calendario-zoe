import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { parseDateKey } from '../domain/dates'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { burstEmbers } from './embers'
import { fallbackFocusTarget } from './focusFallback'
import { endTimeOf, formatDuration } from '../domain/duration'
import { GENERAL_FOLDER } from '../domain/folders'
import { folderSurface } from './folderColors'
import { useFolders } from './FoldersContext'
import { useThemeColors } from '../theme/ThemeContext'

const GAP = 8
const MARGIN = 8

interface Size {
  w: number
  h: number
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))

/** Below the anchor, or above when there is no room; always inside the viewport. */
export function popoverPosition(
  anchor: DOMRect,
  popover: Size,
  viewport: Size,
): { left: number; top: number } {
  const left = clamp(anchor.left, MARGIN, Math.max(MARGIN, viewport.w - popover.w - MARGIN))
  const below = anchor.bottom + GAP
  const above = anchor.top - GAP - popover.h
  const fitsBelow = below + popover.h <= viewport.h - MARGIN
  const top = fitsBelow || above < MARGIN ? below : above
  return { left, top: clamp(top, MARGIN, Math.max(MARGIN, viewport.h - popover.h - MARGIN)) }
}

interface Props {
  item: Item
  anchor: HTMLElement
  dispatch: (action: Action) => void
  /** Deletes the task (the app burns it); without it the popover just dispatches the removal. */
  onRemove?: (item: Item, anchor: HTMLElement) => void
  onClose: () => void
  onEdit: (item: Item) => void
  /** The exit is playing: the popover is inert and hidden from assistive technology, focus has already left it. */
  isClosing?: boolean
}

export function TaskPopover({ item, anchor, dispatch, onRemove, onClose, onEdit, isClosing = false }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const folders = useFolders()
  const theme = useThemeColors()
  const folder = folders.find((f) => f.id === item.folderId) ?? GENERAL_FOLDER

  const place = useCallback(() => {
    const el = ref.current
    if (!el || isClosing) return
    if (!anchor.isConnected) return onClose()
    const { offsetWidth: w, offsetHeight: h } = el
    setPos(
      popoverPosition(anchor.getBoundingClientRect(), { w, h }, { w: window.innerWidth, h: window.innerHeight }),
    )
  }, [anchor, onClose, isClosing])

  // Runs after every render: a popover whose anchor was unmounted closes itself.
  useLayoutEffect(() => {
    if (isClosing) return
    if (!anchor.isConnected) return onClose()
    place()
  }, [anchor, isConfirming, item, onClose, place, isClosing])

  useEffect(() => {
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [place])

  // Focus goes back the moment the close starts (not when the exit ends), and again on unmount.
  const returnFocus = useCallback(() => {
    // Never steal focus that already sits on another control (e.g. the month arrows): act only when it is lost.
    const active = document.activeElement
    const isLost = !active || active === document.body || ref.current?.contains(active)
    if (!isLost) return
    // The anchor is gone when its item was deleted or the month changed: land on the open day panel, else the grid.
    if (anchor.isConnected) return anchor.focus()
    fallbackFocusTarget()?.focus()
  }, [anchor])

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return returnFocus
  }, [returnFocus])

  useLayoutEffect(() => {
    if (isClosing) returnFocus()
  }, [isClosing, returnFocus])

  useEffect(() => {
    if (isClosing) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!ref.current?.contains(target) && !anchor.contains(target)) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [anchor, onClose, isClosing])

  const handleFinish = () => {
    if (!item.done) burstEmbers(anchor.getBoundingClientRect())
    dispatch({ type: 'toggleDone', id: item.id })
    onClose()
  }

  const handleDelete = () => {
    if (!isConfirming) return setIsConfirming(true)
    if (onRemove) onRemove(item, anchor)
    else dispatch({ type: 'remove', id: item.id })
    onClose()
  }

  const cancelDelete = () => {
    setIsConfirming(false)
    deleteRef.current?.focus() // the Cancelar button that had focus is about to leave
  }

  return (
    <div
      ref={ref}
      className="popover"
      role="dialog"
      aria-label={item.title}
      data-closing={isClosing || undefined}
      inert={isClosing}
      aria-hidden={isClosing || undefined}
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <h2 className="pop-title">{item.title}</h2>
      <p className="pop-date" data-testid="pop-date">
        {item.date ? format(parseDateKey(item.date), "EEEE d 'de' MMMM 'de' yyyy", { locale: es }) : 'Sin fecha'}
      </p>
      <div className="pop-meta">
        {item.start && (
          <span data-testid="pop-time">
            {item.durationMin ? `${item.start} – ${endTimeOf(item.start, item.durationMin)} (${formatDuration(item.durationMin)})` : item.start}
          </span>
        )}
        <span className="pop-tag" style={folderSurface(item, folders, theme)}>
          {folder.name}
        </span>
      </div>
      {item.note && <p className="pop-note">{item.note}</p>}
      <div className="pop-actions">
        <button type="button" className="pop-finish" onClick={handleFinish}>
          {item.done ? 'Deshacer' : 'Dar por cumplida'}
        </button>
        <button type="button" onClick={() => onEdit(item)}>
          Editar
        </button>
        <button ref={deleteRef} type="button" className="pop-delete" onClick={handleDelete}>
          {isConfirming ? 'Sí, borrar' : 'Borrar'}
        </button>
        {isConfirming && (
          <button type="button" onClick={cancelDelete}>
            Cancelar
          </button>
        )}
      </div>
    </div>
  )
}
