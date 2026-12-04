import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  FOLDER_COLOR_NAMES, FOLDER_NAME_MAX_LENGTH, FOLDER_PALETTE, GENERAL_FOLDER_ID, folderNameKey, isValidFolderColor, validateFolderName,
} from '../domain/folders'
import type { Folder } from '../domain/types'
import { trapTab } from './focusTrap'
import { useFolders } from './FoldersContext'
import { textColorOn } from './folderColors'
import { useThemeColors } from '../theme/ThemeContext'
import { themedFolderColor } from '../theme/themes'

export interface FolderDraft {
  name: string
  color: string
}

interface Props {
  /** The folder being edited; absent when creating. */
  folder?: Folder
  onSubmit: (draft: FolderDraft) => void
  onCancel: () => void
}

type Errors = Partial<Record<'name' | 'color', string>>

const NAME_ERROR = `El nombre no puede estar vacío ni superar los ${FOLDER_NAME_MAX_LENGTH} caracteres.`
const DUPLICATE_ERROR = 'Ya existe una carpeta con ese nombre.'
/** Arrow keys that move the palette choice, as a step (Home and End jump to the ends). */
const PALETTE_STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
/** The swatch index an arrow, Home or End key leads to from `current` (-1: none chosen), or null for any other key. */
function paletteTarget(key: string, current: number): number | null {
  const count = FOLDER_PALETTE.length
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = PALETTE_STEPS[key]
  return step === undefined ? null : (Math.max(current, 0) + step + count) % count
}
const COLOR_ERROR = 'El color debe tener el formato #rrggbb (por ejemplo #35629a).'

/** The first palette colour no folder uses yet (the first one when all are taken). */
const freshColor = (folders: readonly Folder[]): string =>
  FOLDER_PALETTE.find((c) => !folders.some((f) => f.color.toLowerCase() === c)) ?? FOLDER_PALETTE[0]

/** Create or edit a folder: name, one of the 12 palette colours or a free `#rrggbb`. Validation errors are Spanish and inline. */
export function FolderDialog({ folder, onSubmit, onCancel }: Props) {
  const folders = useFolders()
  const theme = useThemeColors()
  const uid = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const colorRef = useRef<HTMLInputElement>(null)
  const isGeneral = folder?.id === GENERAL_FOLDER_ID
  const [name, setName] = useState(folder?.name ?? '')
  const [color, setColor] = useState(() => folder?.color ?? freshColor(folders))
  const [errors, setErrors] = useState<Errors>({})
  const heading = folder ? 'Editar carpeta' : 'Nueva carpeta'
  const normalizedColor = color.trim().toLowerCase()
  // The one palette Tab stop: the chosen swatch, or the first when the colour is a free one.
  const stopSwatch = FOLDER_PALETTE.includes(normalizedColor) ? normalizedColor : FOLDER_PALETTE[0]

  useEffect(() => {
    // General has no name field: the colour input is the first thing to reach.
    ;(nameRef.current ?? colorRef.current)?.focus()
  }, [])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const cleanName = isGeneral ? (folder?.name ?? '') : validateFolderName(name)
    const next: Errors = {}
    if (cleanName === null) next.name = NAME_ERROR
    else if (folders.some((f) => f.id !== folder?.id && folderNameKey(f.name) === folderNameKey(cleanName))) next.name = DUPLICATE_ERROR
    if (!isValidFolderColor(color.trim())) next.color = COLOR_ERROR
    setErrors(next)
    if (next.name) return nameRef.current?.focus()
    if (next.color) return colorRef.current?.focus()
    if (cleanName !== null) onSubmit({ name: cleanName, color: normalizedColor })
  }

  const choose = (swatch: string) => {
    setColor(swatch)
    setErrors((prev) => ({ ...prev, color: undefined }))
  }
  // A radio group is one Tab stop and its arrows choose (and focus) the neighbour, wrapping at the ends.
  const handlePaletteKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const next = paletteTarget(e.key, FOLDER_PALETTE.indexOf(normalizedColor))
    if (next === null) return
    e.preventDefault()
    e.stopPropagation()
    choose(FOLDER_PALETTE[next])
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Tab') return trapTab(e)
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onCancel()
  }

  return (
    <div className="folder-backdrop folder-popover-backdrop" onMouseDown={onCancel}>
      <form
        className="item-form folder-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-h`}
        noValidate
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
      >
        <h2 id={`${uid}-h`} className="pop-title">{heading}</h2>
        {isGeneral ? (
          <p className="folder-fixed-name">El nombre de General no se puede cambiar; solo su color.</p>
        ) : (
          <>
            <label htmlFor={`${uid}-n`}>Nombre</label>
            <input
              id={`${uid}-n`}
              ref={nameRef}
              type="text"
              value={name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? `${uid}-n-err` : undefined}
              onChange={(e) => {
                setName(e.target.value)
                setErrors((prev) => ({ ...prev, name: undefined }))
              }}
            />
            {errors.name && <p id={`${uid}-n-err`} role="alert" className="form-error">{errors.name}</p>}
          </>
        )}
        <span className="folder-label" id={`${uid}-c`}>Color</span>
        <div className="folder-palette" role="radiogroup" aria-labelledby={`${uid}-c`} onKeyDown={handlePaletteKeyDown}>
          {FOLDER_PALETTE.map((swatch) => (
            <button
              key={swatch}
              type="button"
              role="radio"
              aria-checked={normalizedColor === swatch}
              aria-label={FOLDER_COLOR_NAMES[swatch]}
              tabIndex={swatch === stopSwatch ? 0 : -1}
              className="folder-swatch-btn"
              style={{ background: themedFolderColor(swatch, theme), color: textColorOn(themedFolderColor(swatch, theme), theme) }}
              onClick={() => choose(swatch)}
            >
              {normalizedColor === swatch ? '✓' : ''}
            </button>
          ))}
        </div>
        <label htmlFor={`${uid}-h2`}>Otro color (#rrggbb)</label>
        <div className="folder-pick">
          <span
            className="folder-swatch"
            aria-hidden="true"
            style={{ background: isValidFolderColor(color.trim()) ? themedFolderColor(normalizedColor, theme) : 'transparent' }}
          />
          <input
            id={`${uid}-h2`}
            ref={colorRef}
            type="text"
            value={color}
            spellCheck={false}
            aria-invalid={errors.color ? true : undefined}
            aria-describedby={errors.color ? `${uid}-c-err` : undefined}
            onChange={(e) => {
              setColor(e.target.value)
              setErrors((prev) => ({ ...prev, color: undefined }))
            }}
          />
        </div>
        {errors.color && <p id={`${uid}-c-err`} role="alert" className="form-error">{errors.color}</p>}
        <div className="pop-actions">
          <button type="submit">{folder ? 'Guardar' : 'Crear'}</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}
