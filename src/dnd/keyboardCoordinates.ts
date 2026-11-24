import type { KeyboardCoordinateGetter } from '@dnd-kit/core'
import { scopeToOpenPanel } from './dropScope'

type Direction = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
const DIRECTIONS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
interface Point {
  x: number
  y: number
}

const isAhead = (dir: Direction, from: Point, to: Point): boolean => {
  if (dir === 'ArrowRight') return to.x > from.x
  if (dir === 'ArrowLeft') return to.x < from.x
  if (dir === 'ArrowDown') return to.y > from.y
  return to.y < from.y
}

/** Arrow keys jump to the nearest drop target in that direction instead of nudging by pixels. */
export const jumpToNeighbourTarget: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (!DIRECTIONS.includes(event.code) || !context.collisionRect) return undefined
  event.preventDefault()
  const rect = context.collisionRect
  const from: Point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  let best: { delta: Point; distance: number } | null = null
  for (const container of scopeToOpenPanel(context.droppableContainers.getEnabled())) {
    const target = context.droppableRects.get(container.id)
    if (!target) continue
    const center = { x: target.left + target.width / 2, y: target.top + target.height / 2 }
    const distance = Math.hypot(center.x - from.x, center.y - from.y)
    if (distance < 1 || !isAhead(event.code as Direction, from, center)) continue
    if (!best || distance < best.distance) best = { delta: { x: center.x - from.x, y: center.y - from.y }, distance }
  }
  return best ? { x: currentCoordinates.x + best.delta.x, y: currentCoordinates.y + best.delta.y } : undefined
}
