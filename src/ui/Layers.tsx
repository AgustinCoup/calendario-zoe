import { useMemo } from 'react'
import type { DateKey, Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import type { ItemDraft } from '../state/itemsReducer'
import { DayExpanded } from './DayExpanded'
import { ItemForm } from './ItemForm'
import { TaskPopover } from './TaskPopover'
import { usePresence } from './usePresence'
import { EXIT_MS } from './viewMotion'

/*
 * The three layers that open over the calendar. Each stays mounted for the length of its exit after the app closes it
 * (usePresence: the last value is kept, the layer is inert and hidden from assistive technology, focus has already
 * left it), and a new open replaces it at once.
 */

export interface OpenDay { key: DateKey; opener: HTMLElement; rect: DOMRect }
export interface OpenPopover { id: string; anchor: HTMLElement }
export interface FormState { key: string; initial?: Item; defaultDate: string | null }

interface DayProps {
  day: OpenDay | null
  /** The tasks to draw, folder filter already applied; the day's own are picked here so they outlive its close. */
  items: Item[]
  isTopLayer: boolean
  onClose: () => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: (dateKey: DateKey) => void
}

export function DayLayer({ day, items, isTopLayer, onClose, onOpenTask, onCreate }: DayProps) {
  const { shown, isClosing } = usePresence(day, EXIT_MS)
  const dayItems = useMemo(() => (shown ? items.filter((i) => i.date === shown.key) : []), [items, shown])
  if (!shown) return null
  return (
    <DayExpanded
      dateKey={shown.key}
      items={dayItems}
      originRect={shown.rect}
      opener={shown.opener}
      isTopLayer={isTopLayer}
      isClosing={isClosing}
      onClose={onClose}
      onOpenTask={onOpenTask}
      onCreate={onCreate}
    />
  )
}

interface PopoverProps {
  open: OpenPopover | null
  items: Item[]
  dispatch: (action: Action) => void
  onRemove: (item: Item, anchor: HTMLElement) => void
  onClose: () => void
  onEdit: (item: Item) => void
}

export function PopoverLayer({ open, items, dispatch, onRemove, onClose, onEdit }: PopoverProps) {
  const item = open ? items.find((i) => i.id === open.id) : undefined
  // The item rides along: a task deleted while its popover leaves is still drawn until the exit ends.
  const value = useMemo(() => (open && item ? { item, anchor: open.anchor } : null), [open, item])
  const { shown, isClosing } = usePresence(value, EXIT_MS)
  if (!shown) return null
  return <TaskPopover item={shown.item} anchor={shown.anchor} dispatch={dispatch} onRemove={onRemove} onClose={onClose} onEdit={onEdit} isClosing={isClosing} />
}

interface FormProps {
  form: FormState | null
  defaultFolderId?: string
  onSubmit: (draft: ItemDraft) => void
  onCancel: () => void
}

export function FormLayer({ form, defaultFolderId, onSubmit, onCancel }: FormProps) {
  const { shown, isClosing } = usePresence(form, EXIT_MS)
  if (!shown) return null
  return (
    <ItemForm
      key={shown.key}
      initial={shown.initial}
      defaultDate={shown.defaultDate}
      defaultFolderId={defaultFolderId}
      isClosing={isClosing}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />
  )
}
