import type { DateKey } from '../domain/types'

interface Props {
  dateKey: DateKey
  /** How many tasks the cell does not show. */
  count: number
  /** True in the grid's roving tab-stop cell: only there is the button a Tab stop. */
  isTabStop: boolean
  /** Opens the day panel; `opener` (the button) takes the focus back when it closes. */
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  /** Laid out but invisible and hidden from assistive tech (the month reserves its row while measuring). */
  isPlaceholder?: boolean
}

/** "+N más": the tasks a day cell has no room for, one click (or Enter) away in the day panel. Month and weeks. */
export function MoreButton({ dateKey, count, isTabStop, onOpenDay, isPlaceholder = false }: Props) {
  return (
    <button
      type="button"
      className="more"
      data-fit-more
      style={isPlaceholder ? { visibility: 'hidden' } : undefined}
      tabIndex={isTabStop ? 0 : -1}
      aria-hidden={isPlaceholder ? true : undefined}
      onClick={(e) => {
        // The cell opens the day too: one click, one panel.
        e.stopPropagation()
        onOpenDay(dateKey, e.currentTarget)
      }}
    >
      {`+${count} más`}
    </button>
  )
}
