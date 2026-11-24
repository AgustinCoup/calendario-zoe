import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { validateTitle } from '../domain/validateTitle'
import type { DateKey, Item, Priority } from '../domain/types'
import type { ItemDraft } from '../state/itemsReducer'
import { PRIORITY_TAG } from './TaskPopover'

export { validateTitle }

/** Same palette as the popover tag; every pair reaches AA contrast (tested). */
export const PRIORITY_BUTTON = PRIORITY_TAG
const PRIORITY_ORDER: Priority[] = ['high', 'medium', 'low']

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

interface Props {
  initial?: Item | ItemDraft
  defaultDate: DateKey | null
  onSubmit: (draft: ItemDraft) => void
  onCancel: () => void
}

export function ItemForm({ initial, defaultDate, onSubmit, onCancel }: Props) {
  const uid = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [date, setDate] = useState((initial ? initial.date : defaultDate) ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium')
  const [error, setError] = useState<string | null>(null)
  const heading = initial ? 'Editar tarea' : 'Nueva tarea'

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    titleRef.current?.focus()
    return () => {
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const result = validateTitle(title)
    if (!result.ok) return setError(result.error)
    if (date && !DATE_RE.test(date)) return setError('La fecha no es válida.')
    if (time && !TIME_RE.test(time)) return setError('La hora no es válida.')
    const cleanNote = note.trim()
    onSubmit({
      title: result.title,
      ...(cleanNote ? { note: cleanNote } : {}),
      date: date || null,
      ...(time ? { time } : {}),
      priority,
    })
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onCancel()
  }

  return (
    <div className="form-backdrop">
      <form
        className="item-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-h`}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        noValidate
      >
        <h2 id={`${uid}-h`} className="pop-title">{heading}</h2>
        <label htmlFor={`${uid}-t`}>Título</label>
        <input
          id={`${uid}-t`}
          ref={titleRef}
          type="text"
          value={title}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setTitle(e.target.value)
            setError(null)
          }}
        />
        {error && <p role="alert" className="form-error">{error}</p>}
        <label htmlFor={`${uid}-n`}>Nota</label>
        <textarea id={`${uid}-n`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="form-row">
          <div>
            <label htmlFor={`${uid}-d`}>Fecha</label>
            <input id={`${uid}-d`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${uid}-h2`}>Hora</label>
            <input id={`${uid}-h2`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <div className="form-priority" role="group" aria-label="Prioridad">
          {PRIORITY_ORDER.map((p) => {
            const { label, background, color } = PRIORITY_BUTTON[p]
            return (
              <button
                key={p}
                type="button"
                aria-pressed={priority === p}
                style={{ background, color }}
                onClick={() => setPriority(p)}
              >
                {label}
              </button>
            )
          })}
        </div>
        <div className="pop-actions">
          <button type="submit" className="pop-finish">Guardar</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}
