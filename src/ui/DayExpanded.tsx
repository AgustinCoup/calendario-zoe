import { useDndContext } from '@dnd-kit/core'
import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { MouseEvent } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { priorityDropId } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import { useItemDraggable } from '../dnd/useItemDraggable'
import { parseDateKey } from '../domain/dates'
import { sortItems } from '../domain/order'
import type { DateKey, Item, Priority } from '../domain/types'
import { PRIORITY_TAG } from './priorityPalette'
import { trapTab } from './useFocusTrap'
import { useGrowFrom } from './useGrowFrom'

const GROUPS: Priority[] = ['high', 'medium', 'low']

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
}

function DayItem({ item, onOpen }: { item: Item; onOpen: Props['onOpenTask'] }) {
  const drag = useItemDraggable(item, 'day')
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      type="button"
      data-testid="day-item"
      data-item-id={item.id}
      className={`day-item${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
      onClick={(e) => onOpen(item.id, e.currentTarget)}
    >
      <span className="day-item-title">
        {item.time && <em>{item.time}</em>}
        {item.title}
      </span>
      {item.note && <span className="day-item-note">{item.note}</span>}
    </button>
  )
}

interface GroupProps {
  priority: Priority
  items: Item[]
  onOpen: Props['onOpenTask']
}

function PriorityGroup({ priority, items, onOpen }: GroupProps) {
  const drop = useDropTarget(priorityDropId(priority))
  const { label, background } = PRIORITY_TAG[priority]
  return (
    <section
      ref={drop.ref}
      {...drop.attrs}
      className={`day-group${drop.isOver ? ' drop-over' : ''}`}
      data-priority={priority}
    >
      <h3 style={{ borderColor: background }}>{label}</h3>
      {items.length === 0 ? (
        <p className="day-empty">Nada por aquí</p>
      ) : (
        items.map((item) => <DayItem key={item.id} item={item} onOpen={onOpen} />)
      )}
    </section>
  )
}

export function DayExpanded(props: Props) {
  const { dateKey, items, onClose, originRect, opener, isTopLayer: isTopLayerProp = true, onOpenTask, onCreate } = props
  // While a drag is live Esc belongs to the drag (it cancels it), not to the panel.
  const isTopLayer = isTopLayerProp && !useDndContext().active
  const headingId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const pressedOnBackdrop = useRef(false)
  const mode = useGrowFrom(panelRef, contentRef, originRect)
  const sorted = sortItems(items)

  useEffect(() => {
    const panel = panelRef.current
    panel?.focus()
    return () => {
      // Only when focus is lost: a click on another control (e.g. the month arrows) keeps it.
      const active = document.activeElement
      const isLost = !active || active === document.body || panel?.contains(active)
      if (!isLost) return
      const cell = document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${dateKey}"]`)
      const target = opener?.isConnected ? opener : (cell ?? document.querySelector<HTMLElement>('[role="grid"]'))
      target?.focus()
    }
  }, [opener, dateKey])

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
    <div className="day-backdrop" onMouseDown={onBackdropDown} onClick={onBackdropClick}>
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
            {GROUPS.map((priority) => (
              <PriorityGroup key={priority} priority={priority} items={sorted.filter((it) => it.priority === priority)} onOpen={onOpenTask} />
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
