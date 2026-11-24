import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { isRealDateKey, MAX_DATE_KEY, MIN_DATE_KEY } from '../domain/dates'
import { validateTitle } from '../domain/validateTitle'
import type { DateKey, Item, Priority } from '../domain/types'
import type { ItemDraft } from '../state/itemsReducer'
import { PRIORITY_TAG, UNPRESSED_BUTTON } from './priorityPalette'

const PRIORITY_ORDER: Priority[] = ['high', 'medium', 'low']
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const FOCUSABLE = 'input, textarea, select, button:not([disabled])'

type Errors = Partial<Record<'title' | 'date' | 'time', string>>

interface Props {
  initial?: Item | ItemDraft
  defaultDate: DateKey | null
  onSubmit: (draft: ItemDraft) => void
  onCancel: () => void
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} role="alert" className="form-error">{message}</p> : null
}

/** Keeps Tab and Shift+Tab inside the dialog. */
function trapTab(e: KeyboardEvent<HTMLElement>) {
  const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
  if (nodes.length === 0) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement
  if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

export function ItemForm({ initial, defaultDate, onSubmit, onCancel }: Props) {
  const uid = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [date, setDate] = useState((initial ? initial.date : defaultDate) ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium')
  const [errors, setErrors] = useState<Errors>({})
  const heading = initial ? 'Editar tarea' : 'Nueva tarea'

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    titleRef.current?.focus()
    return () => {
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  const clearError = (field: keyof Errors) => setErrors((prev) => ({ ...prev, [field]: undefined }))

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const result = validateTitle(title)
    const next: Errors = {}
    if (!result.ok) next.title = result.error
    if (date && !isRealDateKey(date)) next.date = 'La fecha no es válida (desde 1900).'
    if (time && !TIME_RE.test(time)) next.time = 'La hora no es válida.'
    setErrors(next)
    if (!result.ok || next.date || next.time) return
    const cleanNote = note.trim()
    onSubmit({
      title: result.title,
      ...(cleanNote ? { note: cleanNote } : {}),
      date: date || null,
      ...(time ? { time } : {}),
      priority,
    })
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Tab') return trapTab(e)
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onCancel()
  }

  const invalid = (field: keyof Errors) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${uid}-${field}-err` : undefined,
  })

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
          {...invalid('title')}
          onChange={(e) => {
            setTitle(e.target.value)
            clearError('title')
          }}
        />
        <FieldError id={`${uid}-title-err`} message={errors.title} />
        <label htmlFor={`${uid}-n`}>Nota</label>
        <textarea id={`${uid}-n`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="form-row">
          <div>
            <label htmlFor={`${uid}-d`}>Fecha</label>
            <input
              id={`${uid}-d`}
              type="date"
              min={MIN_DATE_KEY}
              max={MAX_DATE_KEY}
              value={date}
              {...invalid('date')}
              onChange={(e) => {
                setDate(e.target.value)
                clearError('date')
              }}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-h2`}>Hora</label>
            <input
              id={`${uid}-h2`}
              type="time"
              value={time}
              {...invalid('time')}
              onChange={(e) => {
                setTime(e.target.value)
                clearError('time')
              }}
            />
          </div>
        </div>
        <FieldError id={`${uid}-date-err`} message={errors.date} />
        <FieldError id={`${uid}-time-err`} message={errors.time} />
        <div className="form-priority" role="group" aria-label="Prioridad">
          {PRIORITY_ORDER.map((p) => {
            const { label, background, color } = PRIORITY_TAG[p]
            const isPressed = priority === p
            const style = isPressed
              ? { background, color, borderColor: background }
              : { ...UNPRESSED_BUTTON, borderColor: background }
            return (
              <button key={p} type="button" aria-pressed={isPressed} style={style} onClick={() => setPriority(p)}>
                {isPressed && <span aria-hidden="true">✓ </span>}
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
