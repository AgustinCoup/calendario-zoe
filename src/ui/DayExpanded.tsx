import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { MouseEvent } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { parseDateKey } from '../domain/dates'
import { sortItems } from '../domain/order'
import type { DateKey, Item, Priority } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { PRIORITY_TAG } from './priorityPalette'
import { trapTab } from './useFocusTrap'
import { useGrowFrom } from './useGrowFrom'

const GROUPS: Priority[] = ['high', 'medium', 'low']

interface Props {
  dateKey: DateKey
  items: Item[]
  /** Unused for now; used by Task 10 (drag to change priority). */
  dispatch?: (action: Action) => void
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
  return (
    <button
      type="button"
      data-testid="day-item"
      data-item-id={item.id}
      className={`day-item${item.done ? ' done' : ''}`}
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

export function DayExpanded(props: Props) {
  const { dateKey, items, onClose, originRect, opener, isTopLayer = true, onOpenTask, onCreate } = props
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
            {GROUPS.map((priority) => {
              const { label, background } = PRIORITY_TAG[priority]
              const group = sorted.filter((it) => it.priority === priority)
              return (
                <section key={priority} className="day-group" data-priority={priority}>
                  <h3 style={{ borderColor: background }}>{label}</h3>
                  {group.length === 0 ? (
                    <p className="day-empty">Nada por aquí</p>
                  ) : (
                    group.map((item) => <DayItem key={item.id} item={item} onOpen={onOpenTask} />)
                  )}
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
