import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { sortItems } from '../domain/order'
import type { Item } from '../domain/types'
import { INK_TEXT } from './heatColors'
import { PRIORITY_TAG } from './priorityPalette'

/** Finished chips: muted parchment with ink text (AA, tested); the priority stays as a left stripe. */
export const DONE_CHIP = { background: '#cdbd91', color: INK_TEXT }
const STRIPE_WIDTH = '4px'

/** Turns a vertical wheel into horizontal scrolling, only while the strip overflows. */
function useWheelToHorizontal(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref])
}

interface Props {
  items: Item[]
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: () => void
}

/** Wood strip with the undated items as chips, scrolling sideways; the "+" stays put. */
export function Tray({ items, onOpenTask, onCreate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  useWheelToHorizontal(scrollRef)
  const pending = sortItems(items.filter((i) => i.date === null))
  const open = (e: MouseEvent<HTMLButtonElement>, id: string) => onOpenTask(id, e.currentTarget)
  return (
    <footer className="tray">
      <span className="tray-label">Pendientes</span>
      <div ref={scrollRef} className="tray-scroll" tabIndex={0} role="region" aria-label="Lista de pendientes">
        {pending.length === 0 ? (
          <span className="tray-empty">Sin pendientes</span>
        ) : (
          <ul className="tray-list">
            {pending.map((item) => {
              const tag = PRIORITY_TAG[item.priority]
              const style = item.done
                ? { ...DONE_CHIP, borderLeft: `${STRIPE_WIDTH} solid ${tag.background}` }
                : { background: tag.background, color: tag.color }
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid="tray-chip"
                    className={`tray-chip${item.done ? ' done' : ''}`}
                    data-tray-id={item.id}
                    style={style}
                    title={item.title}
                    onClick={(e) => open(e, item.id)}
                  >
                    {item.title}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <button type="button" className="tray-create" aria-label="Nueva tarea en la bandeja" onClick={onCreate}>
        +
      </button>
    </footer>
  )
}
