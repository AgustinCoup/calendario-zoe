import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { TRAY_DROP_ID } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import { useItemDraggable } from '../dnd/useItemDraggable'
import { sortItems } from '../domain/order'
import type { Item } from '../domain/types'
import { DONE_STRIPE_WIDTH, DONE_SURFACE, PRIORITY_TAG } from './priorityPalette'

export const DONE_CHIP = DONE_SURFACE

const PAGE_MODE = 2
/** Fractional scroll positions can stop up to a pixel short of the true end. */
const END_TOLERANCE_PX = 1
const LINE_HEIGHT_PX = 16
/** Pixels per delta unit by WheelEvent.deltaMode (pages are scaled by the strip width). */
const WHEEL_UNIT: Record<number, number> = { 0: 1, 1: LINE_HEIGHT_PX, [PAGE_MODE]: 1 }

/** Turns a vertical wheel into horizontal scrolling, only while the strip overflows. */
function useWheelToHorizontal(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      const delta = e.deltaY * (WHEEL_UNIT[e.deltaMode] ?? 1) * (e.deltaMode === PAGE_MODE ? el.clientWidth : 1)
      // At either end the default goes through, so the page can still scroll.
      const atStart = el.scrollLeft <= 0
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - END_TOLERANCE_PX
      if ((delta < 0 && atStart) || (delta > 0 && atEnd)) return
      e.preventDefault()
      el.scrollLeft += delta
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref])
}

interface ChipProps {
  item: Item
  onOpen: (e: MouseEvent<HTMLButtonElement>, id: string) => void
}

function TrayChip({ item, onOpen }: ChipProps) {
  const drag = useItemDraggable(item, 'tray')
  const tag = PRIORITY_TAG[item.priority]
  const style = item.done
    ? { ...DONE_CHIP, borderLeft: `${DONE_STRIPE_WIDTH} solid ${tag.background}` }
    : { background: tag.background, color: tag.color }
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      type="button"
      data-testid="tray-chip"
      className={`tray-chip${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
      data-tray-id={item.id}
      style={style}
      title={item.title}
      onClick={(e) => onOpen(e, item.id)}
    >
      {item.title}
    </button>
  )
}

interface Props {
  items: Item[]
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: () => void
  /** Annotate mode: the tray neither focuses nor reacts. */
  isInert?: boolean
}

/** Wood strip with the undated items as chips, scrolling sideways; the "+" stays put. */
export function Tray({ items, onOpenTask, onCreate, isInert = false }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const drop = useDropTarget(TRAY_DROP_ID)
  useWheelToHorizontal(scrollRef)
  const pending = sortItems(items.filter((i) => i.date === null))
  const open = (e: MouseEvent<HTMLButtonElement>, id: string) => onOpenTask(id, e.currentTarget)
  return (
    <footer ref={drop.ref} {...drop.attrs} inert={isInert} className={`tray${drop.isOver ? ' drop-over' : ''}`}>
      <span className="tray-label">Pendientes</span>
      <div ref={scrollRef} className="tray-scroll" tabIndex={0} role="region" aria-label="Lista de pendientes">
        {pending.length === 0 ? (
          <span className="tray-empty">Sin pendientes</span>
        ) : (
          <ul className="tray-list">
            {pending.map((item) => (
              <li key={item.id}>
                <TrayChip item={item} onOpen={open} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="tray-create" aria-label="Nueva tarea en la bandeja" onClick={onCreate}>
        +
      </button>
    </footer>
  )
}
