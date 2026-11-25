import type { Announcements } from '@dnd-kit/core'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { parseDateKey } from '../domain/dates'
import type { Folder, Item } from '../domain/types'
import type { DragData } from './dragData'
import { folderIdOfDrop, isDayItemDropId, PANEL_DROP_ID } from './resolveDrop'

export const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    'Para mover esta tarea pulsa M, muévete con las flechas entre días, «sin fecha» y carpetas ' +
    '(en el panel de un día, entre sus tareas sin hora), ' +
    'suelta con Espacio o Intro y cancela con Escape. También puedes cambiar la fecha al editarla.',
}

/** What the announcements need to name a target; both are optional (the id alone still gives a sentence). */
export interface TargetNames {
  folders?: readonly Folder[]
  items?: readonly Item[]
}

/** Spanish description of a drop target id (day, tray, folder tab, or the open day panel and its rows). */
export function describeTarget(overId: string, names: TargetNames = {}): string {
  if (overId === 'tray') return 'sin fecha'
  if (overId === PANEL_DROP_ID) return 'el final de la lista del día'
  if (isDayItemDropId(overId)) {
    const title = names.items?.find((i) => `dayitem:${i.id}` === overId)?.title
    return title ? `la tarea ${title}` : 'otra tarea del día'
  }
  const folderId = folderIdOfDrop(overId)
  if (folderId !== null) {
    const name = names.folders?.find((f) => f.id === folderId)?.name
    return name ? `la carpeta ${name}` : 'una carpeta'
  }
  if (overId.startsWith('day:')) {
    return format(parseDateKey(overId.slice('day:'.length)), "EEEE d 'de' MMMM", { locale: es })
  }
  return 'una zona no válida'
}

const titleOf = (active: { data: { current?: unknown } }): string =>
  (active.data.current as DragData | undefined)?.title ?? 'sin título'

export const createAnnouncements = (names: TargetNames = {}): Announcements => ({
  onDragStart: ({ active }) => `Tarea ${titleOf(active)} recogida.`,
  onDragOver: ({ active, over }) =>
    over
      ? `Tarea ${titleOf(active)} sobre ${describeTarget(String(over.id), names)}.`
      : `Tarea ${titleOf(active)} fuera de cualquier destino.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `Tarea ${titleOf(active)} soltada sobre ${describeTarget(String(over.id), names)}.`
      : `Tarea ${titleOf(active)} soltada fuera de cualquier destino.`,
  onDragCancel: ({ active }) => `Movimiento cancelado. La tarea ${titleOf(active)} no se ha movido.`,
})
