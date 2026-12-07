import { useDndContext } from '@dnd-kit/core'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { MouseEvent } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { dayItemDropId, PANEL_DROP_ID } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import { useItemDraggable } from '../dnd/useItemDraggable'
import { parseDateKey } from '../domain/dates'
import { sortItems } from '../domain/order'
import type { DateKey, Item } from '../domain/types'
import { taskStyle } from './folderColors'
import { useFolders } from './FoldersContext'
import { useThemeColors } from '../theme/ThemeContext'
import { trapTab } from './focusTrap'
import { useFlip } from './useFlip'
import { useGrowFrom } from './useGrowFrom'

interface Props {
  dateKey: DateKey
  items: Item[]
  onClose: () => void
  originRect: DOMRect
  /** Element that opened the day; focus goes back to it on close. */
  opener?: HTMLElement | null
  /** False while a popover or the form sits above the day: Esc then belongs to that layer. */
  isTopLayer?: boolean
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: (dateKey: DateKey) => void
  /** The exit is playing: the panel is inert and hidden from assistive technology, focus has already left it. */
  isClosing?: boolean
}

function DayItem({ item, onOpen }: { item: Item; onOpen: Props['onOpenTask'] }) {
  const drag = useItemDraggable(item, 'day')
  // Only pending untimed rows take part in the manual order: they are the drop targets.
  const drop = useDropTarget(dayItemDropId(item.id), item.done || Boolean(item.start))
  const { ref: setDragRef } = drag
  const { ref: setDropRef } = drop
  const setRef = useCallback(
    (el: HTMLButtonElement | null) => {
      setDragRef(el)
      setDropRef(el)
    },
    [setDragRef, setDropRef],
  )
  return (
    <button
      ref={setRef}
      {...drag.bind}
      {...drop.attrs}
      type="button"
      data-testid="day-item"
      data-item-id={item.id}
      className={`day-item${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}${drop.isOver ? ' drop-over' : ''}`}
      style={taskStyle(item, useFolders(), useThemeColors())}
      onClick={(e) => onOpen(item.id, e.currentTarget)}
    >
      <span className="day-item-title">
        {item.start && <em>{item.start}</em>}
        {item.title}
      </span>
      {item.note && <span className="day-item-note">{item.note}</span>}
    </button>
  )
}

interface ListProps {
  items: Item[]
  onOpen: Props['onOpenTask']
}

/** The day as one list: timed tasks by hour, then the untimed ones in their manual order. */
function DayList({ items, onOpen }: ListProps) {
  const drop = useDropTarget(PANEL_DROP_ID)
  const listRef = useRef<HTMLElement | null>(null)
  const { ref: setDropRef } = drop
  const setRef = useCallback(
    (el: HTMLElement | null) => {
      listRef.current = el
      setDropRef(el)
    },
    [setDropRef],
  )
  // A reorder (or a task dropped into the day) slides the rows to their new places.
  useFlip(listRef, [items])
  return (
    <section ref={setRef} {...drop.attrs} className={`day-list${drop.isOver ? ' drop-over' : ''}`}>
      {items.length === 0 ? (
        <p className="day-empty">Nada por aquí</p>
      ) : (
        items.map((item) => <DayItem key={item.id} item={item} onOpen={onOpen} />)
      )}
    </section>
  )
}

export function DayExpanded(props: Props) {
  const { dateKey, items, onClose, originRect, opener, isTopLayer: isTopLayerProp = true, onOpenTask, onCreate, isClosing = false } = props
  // While a drag is live Esc belongs to the drag (it cancels it), not to the panel.
  const isTopLayer = isTopLayerProp && !isClosing && !useDndContext().active
  const headingId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const pressedOnBackdrop = useRef(false)
  const mode = useGrowFrom(panelRef, contentRef, originRect, isClosing)
  const sorted = useMemo(() => sortItems(items), [items])

  // Focus goes back to the opener the moment the close starts (not when the exit ends), and again on unmount.
  const returnFocus = useCallback(() => {
    // Only when focus is lost: a click on another control (e.g. the month arrows) keeps it.
    const active = document.activeElement
    const isLost = !active || active === document.body || panelRef.current?.contains(active)
    if (!isLost) return
    const cell = document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${dateKey}"]`)
    const target = opener?.isConnected ? opener : (cell ?? document.querySelector<HTMLElement>('[role="grid"]'))
    target?.focus()
  }, [opener, dateKey])

  useEffect(() => {
    panelRef.current?.focus()
    return returnFocus
  }, [returnFocus])

  useLayoutEffect(() => {
    if (isClosing) returnFocus()
  }, [isClosing, returnFocus])

  useEffect(() => {
    if (!isTopLayer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isTopLayer, onClose])

  // A press that dismissed a popover must not also close the day on the click that follows.
  const onBackdropDown = (e: MouseEvent) => {
    pressedOnBackdrop.current = isTopLayer && e.target === e.currentTarget
  }
  const onBackdropClick = (e: MouseEvent) => {
    if (pressedOnBackdrop.current && e.target === e.currentTarget) onClose()
    pressedOnBackdrop.current = false
  }

  const title = format(parseDateKey(dateKey), "EEEE d 'de' MMMM", { locale: es })

  return createPortal(
    <div
      className="day-backdrop"
      data-closing={isClosing || undefined}
      inert={isClosing}
      aria-hidden={isClosing || undefined}
      onMouseDown={onBackdropDown}
      onClick={onBackdropClick}
    >
      <div
        ref={panelRef}
        className="day-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        data-motion={mode}
        tabIndex={-1}
        onKeyDown={(e) => e.key === 'Tab' && trapTab(e)}
      >
        <div ref={contentRef} className="day-content">
          <header className="day-head">
            <h2 id={headingId}>{title}</h2>
            <button type="button" className="day-add" aria-label="Nueva tarea" onClick={() => onCreate(dateKey)}>
              +
            </button>
            <button type="button" className="day-close" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>
          <div className="day-body">
            <DayList items={sorted} onOpen={onOpenTask} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
