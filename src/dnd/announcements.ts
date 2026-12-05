import type { Announcements } from '@dnd-kit/core'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { parseDateKey } from '../domain/dates'
import type { Folder, Item } from '../domain/types'
import type { DragData } from './dragData'
import { folderIdOfDrop, isDayItemDropId, PANEL_DROP_ID } from './resolveDrop'
import type { WeekTarget } from './timeDrop'
import { weekRangeOf } from './weekDrag'

export const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    'Para mover esta tarea pulsa M, muévete con las flechas entre días, «sin fecha» y carpetas ' +
    '(en el panel de un día, entre sus tareas sin hora), ' +
    'suelta con Espacio o Intro y cancela con Escape. ' +
    'En las vistas de semanas, izquierda y derecha cambian de día y arriba y abajo mueven la hora un paso: ' +
    '5 minutos en una semana, 15 en dos y una hora en tres (con Mayús, de hora en hora); R cambia la duración. ' +
    'También puedes cambiar la fecha al editarla.',
}

/** What the announcements need to name a target; both are optional (the id alone still gives a sentence). */
export interface TargetNames {
  folders?: readonly Folder[]
  items?: readonly Item[]
}

const dayName = (dateKey: string): string => format(parseDateKey(dateKey), "EEEE d 'de' MMMM", { locale: es })

/** "jueves 3 de diciembre, 10:15" (or "..., todo el día" for the all-day strip). */
export const describeWeekTarget = (target: WeekTarget): string => `${dayName(target.date)}, ${target.start ?? 'todo el día'}`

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
  if (overId.startsWith('day:')) return dayName(overId.slice('day:'.length))
  return 'una zona no válida'
}

const titleOf = (active: { data: { current?: unknown } }): string =>
  (active.data.current as DragData | undefined)?.title ?? 'sin título'

type Over = Parameters<typeof weekRangeOf>[0] & { id: string | number }

/** `getTarget` gives the day and hour of the drag in progress; it is used only while over a week cell. */
export const createAnnouncements = (names: TargetNames = {}, getTarget: () => WeekTarget | null = () => null): Announcements => {
  const weekTarget = (over: Over | null): string | null => {
    const target = weekRangeOf(over) ? getTarget() : null
    return target ? describeWeekTarget(target) : null
  }
  const where = (over: Over): string => weekTarget(over) ?? describeTarget(String(over.id), names)
  return {
    onDragStart: ({ active }) => `Tarea ${titleOf(active)} recogida.`,
    onDragMove: ({ active, over }) => {
      const text = weekTarget(over)
      return text ? `Tarea ${titleOf(active)} sobre ${text}.` : undefined
    },
    onDragOver: ({ active, over }) =>
      over ? `Tarea ${titleOf(active)} sobre ${where(over)}.` : `Tarea ${titleOf(active)} fuera de cualquier destino.`,
    onDragEnd: ({ active, over }) =>
      over ? `Tarea ${titleOf(active)} soltada sobre ${where(over)}.` : `Tarea ${titleOf(active)} soltada fuera de cualquier destino.`,
    onDragCancel: ({ active }) => `Movimiento cancelado. La tarea ${titleOf(active)} no se ha movido.`,
  }
}
