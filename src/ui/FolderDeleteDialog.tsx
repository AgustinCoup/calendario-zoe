import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { trapTab } from './focusTrap'

export type DeleteMode = 'move' | 'remove'

interface Props {
  name: string
  taskCount: number
  /** `move` sends the tasks to General; `remove` deletes the folder and its tasks. Called once, after every confirmation. */
  onDelete: (mode: DeleteMode) => void
  onCancel: () => void
}

const tasksOf = (n: number): string => (n === 1 ? '1 tarea' : `${n} tareas`)

/** Delete flow of a folder: a simple confirm when empty, else move / remove (with a second confirmation) / cancel. */
export function FolderDeleteDialog({ name, taskCount, onDelete, onCancel }: Props) {
  const uid = useId()
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false)
  const safeRef = useRef<HTMLButtonElement>(null)

  // The safe button takes the focus on every step, so Enter never destroys anything by accident.
  useEffect(() => safeRef.current?.focus(), [isConfirmingRemoval])

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Tab') return trapTab(e)
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onCancel()
  }

  const isEmpty = taskCount === 0
  return (
    <div className="form-backdrop folder-backdrop">
      <div
        className="item-form folder-delete"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${uid}-h`}
        aria-describedby={`${uid}-d`}
        onKeyDown={handleKeyDown}
      >
        <h2 id={`${uid}-h`} className="pop-title">
          {isConfirmingRemoval ? '¿Seguro?' : 'Eliminar carpeta'}
        </h2>
        <p id={`${uid}-d`} className="folder-delete-text">
          {isEmpty && `¿Eliminar la carpeta «${name}»?`}
          {!isEmpty && !isConfirmingRemoval && `La carpeta «${name}» tiene ${tasksOf(taskCount)}. ¿Qué quieres hacer con ellas?`}
          {isConfirmingRemoval && `Se eliminarán la carpeta «${name}» y sus ${tasksOf(taskCount)} para siempre. No se puede deshacer.`}
        </p>
        <div className="pop-actions">
          {isEmpty && (
            <>
              <button type="button" className="pop-delete" onClick={() => onDelete('remove')}>
                Eliminar carpeta
              </button>
              <button ref={safeRef} type="button" onClick={onCancel}>
                Cancelar
              </button>
            </>
          )}
          {!isEmpty && !isConfirmingRemoval && (
            <>
              <button type="button" onClick={() => onDelete('move')}>
                Mover {tasksOf(taskCount)} a General
              </button>
              <button type="button" className="pop-delete" onClick={() => setIsConfirmingRemoval(true)}>
                {taskCount === 1 ? 'Eliminar la carpeta y su tarea' : `Eliminar la carpeta y sus ${taskCount} tareas`}
              </button>
              <button ref={safeRef} type="button" onClick={onCancel}>
                Cancelar
              </button>
            </>
          )}
          {isConfirmingRemoval && (
            <>
              <button type="button" className="pop-delete" onClick={() => onDelete('remove')}>
                Sí, eliminar {tasksOf(taskCount)}
              </button>
              <button ref={safeRef} type="button" onClick={() => setIsConfirmingRemoval(false)}>
                Volver
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
