import type { Announcements } from '@dnd-kit/core'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { parseDateKey } from '../domain/dates'
import type { DragData } from './dragData'
import { PANEL_DROP_ID } from './resolveDrop'

export const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    'Para mover esta tarea pulsa M, muévete con las flechas entre días y pendientes, ' +
    'suelta con Espacio o Intro y cancela con Escape. También puedes cambiar la fecha al editarla.',
}

/** Spanish description of a drop target id (day, tray or the open day panel). */
export function describeTarget(overId: string): string {
  if (overId === 'tray') return 'pendientes'
  if (overId === PANEL_DROP_ID) return 'el panel del día'
  if (overId.startsWith('day:')) {
    return format(parseDateKey(overId.slice('day:'.length)), "EEEE d 'de' MMMM", { locale: es })
  }
  return 'una zona no válida'
}

const titleOf = (active: { data: { current?: unknown } }): string =>
  (active.data.current as DragData | undefined)?.title ?? 'sin título'

export const announcements: Announcements = {
  onDragStart: ({ active }) => `Tarea ${titleOf(active)} recogida.`,
  onDragOver: ({ active, over }) =>
    over
      ? `Tarea ${titleOf(active)} sobre ${describeTarget(String(over.id))}.`
      : `Tarea ${titleOf(active)} fuera de cualquier destino.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `Tarea ${titleOf(active)} soltada sobre ${describeTarget(String(over.id))}.`
      : `Tarea ${titleOf(active)} soltada fuera de cualquier destino.`,
  onDragCancel: ({ active }) => `Movimiento cancelado. La tarea ${titleOf(active)} no se ha movido.`,
}
