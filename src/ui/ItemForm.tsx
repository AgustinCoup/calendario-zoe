import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react'
import { isRealDateKey, MAX_DATE_KEY, MIN_DATE_KEY } from '../domain/dates'
import { NOTE_MAX_LENGTH, clipToCodePoints, codePointCount, validateTitle } from '../domain/validateTitle'
import { DURATION_MAX_MIN, DURATION_STEP_MIN, toMinutes } from '../domain/duration'
import { GENERAL_FOLDER_ID } from '../domain/folders'
import type { DateKey, Item } from '../domain/types'
import type { ItemDraft } from '../state/itemsReducer'
import { folderSurface } from './folderColors'
import { useFolders } from './FoldersContext'
import { trapTab } from './focusTrap'

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

type Errors = Partial<Record<'title' | 'date' | 'time' | 'duration', string>>

const DIGITS_RE = /^\d+$/

/** The Spanish error of a duration field, or null when it is valid (empty means "no duration"). */
function durationError(raw: string, start: string): string | null {
  const text = raw.trim()
  if (text === '') return null
  if (!DIGITS_RE.test(text)) return 'La duración debe ser un número entero de minutos.'
  const minutes = Number(text)
  if (minutes % DURATION_STEP_MIN !== 0 || minutes < DURATION_STEP_MIN) {
    return `La duración debe ser un múltiplo de ${DURATION_STEP_MIN} minutos (mínimo ${DURATION_STEP_MIN}).`
  }
  if (minutes > DURATION_MAX_MIN) return `La duración máxima es de ${DURATION_MAX_MIN} minutos (24 h).`
  if (start && TIME_RE.test(start) && toMinutes(start) + minutes > DURATION_MAX_MIN) return 'La tarea no puede pasar de las 24:00.'
  return null
}

interface Props {
  initial?: Item | ItemDraft
  defaultDate: DateKey | null
  onSubmit: (draft: ItemDraft) => void
  onCancel: () => void
  /** Folder preselected for a new task (the active folder filter); General when missing or unknown. */
  defaultFolderId?: string
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} role="alert" className="form-error">{message}</p> : null
}

export function ItemForm({ initial, defaultDate, onSubmit, onCancel, defaultFolderId }: Props) {
  const folders = useFolders()
  const uid = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const timeRef = useRef<HTMLInputElement>(null)
  const durationRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  // An already-long note may be edited without losing its tail: the limit is never below its opening length.
  const [openingNote] = useState(initial?.note ?? '')
  const noteLimit = Math.max(NOTE_MAX_LENGTH, codePointCount(openingNote))
  const [date, setDate] = useState((initial ? initial.date : defaultDate) ?? '')
  const [time, setTime] = useState(initial?.start ?? '')
  const [duration, setDuration] = useState(initial?.durationMin ? String(initial.durationMin) : '')
  const [folderId, setFolderId] = useState(() => {
    const wanted = initial?.folderId ?? defaultFolderId ?? GENERAL_FOLDER_ID
    return folders.some((f) => f.id === wanted) ? wanted : GENERAL_FOLDER_ID
  })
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

  // A paste past the limit is cut at once; the caret goes back to where the paste ended.
  const changeNote = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { value, selectionStart } = e.target
    const next = clipToCodePoints(value, noteLimit)
    setNote(next)
    if (next !== value) {
      const at = Math.min(selectionStart, next.length)
      queueMicrotask(() => noteRef.current?.setSelectionRange(at, at))
    }
  }
  const noteCount = codePointCount(note)
  const isStuckLong = noteLimit > NOTE_MAX_LENGTH && noteCount >= noteLimit

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const result = validateTitle(title)
    const next: Errors = {}
    if (!result.ok) next.title = result.error
    if (date && !isRealDateKey(date)) next.date = 'La fecha no es válida (desde 1900).'
    if (time && !TIME_RE.test(time)) next.time = 'La hora no es válida.'
    const durationProblem = durationError(duration, time)
    if (durationProblem) next.duration = durationProblem
    // A duration needs a start: the error sits on the start field, where the missing value is.
    else if (duration.trim() && !time) next.time = 'La duración necesita una hora de inicio.'
    setErrors(next)
    // The first invalid field, in form order, takes the focus (and its error is announced by aria-describedby).
    const firstInvalid = next.title ? titleRef : next.date ? dateRef : next.time ? timeRef : next.duration ? durationRef : null
    if (firstInvalid) return firstInvalid.current?.focus()
    if (!result.ok) return
    const cleanNote = note.trim()
    onSubmit({
      title: result.title,
      ...(cleanNote ? { note: cleanNote } : {}),
      date: date || null,
      ...(time ? { start: time } : {}),
      ...(time && duration.trim() ? { durationMin: Number(duration) } : {}),
      folderId,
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
        <textarea
          id={`${uid}-n`}
          ref={noteRef}
          rows={3}
          value={note}
          aria-describedby={`${uid}-n-count`}
          onChange={changeNote}
        />
        <span id={`${uid}-n-count`} className="note-count" role={noteCount >= noteLimit ? 'status' : undefined}>
          {noteCount}/{noteLimit}
        </span>
        <span className="form-error note-warning" aria-live="polite">
          {isStuckLong ? `Esta nota ya superaba ${NOTE_MAX_LENGTH} caracteres: no se puede alargar más` : ''}
        </span>
        <label htmlFor={`${uid}-f`}>Carpeta</label>
        <div className="folder-pick">
          <span
            className="folder-swatch"
            data-testid="folder-swatch"
            aria-hidden="true"
            style={{ background: folderSurface({ folderId }, folders).background }}
          />
          <select id={`${uid}-f`} value={folderId} onChange={(e) => setFolderId(e.target.value)}>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id} style={folderSurface({ folderId: folder.id }, folders)}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <div>
            <label htmlFor={`${uid}-d`}>Fecha</label>
            <input
              id={`${uid}-d`}
              ref={dateRef}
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
              ref={timeRef}
              type="time"
              value={time}
              {...invalid('time')}
              onChange={(e) => {
                setTime(e.target.value)
                clearError('time')
              }}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-u`}>Duración (min)</label>
            <input
              id={`${uid}-u`}
              ref={durationRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={duration}
              {...invalid('duration')}
              onChange={(e) => {
                setDuration(e.target.value)
                clearError('duration')
                clearError('time')
              }}
            />
          </div>
        </div>
        <FieldError id={`${uid}-date-err`} message={errors.date} />
        <FieldError id={`${uid}-time-err`} message={errors.time} />
        <FieldError id={`${uid}-duration-err`} message={errors.duration} />
        <div className="pop-actions">
          <button type="submit" className="pop-finish">Guardar</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}
