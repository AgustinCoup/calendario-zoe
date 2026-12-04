import type { KeyboardCoordinateGetter } from '@dnd-kit/core'
import { scopeToOpenPanel } from './dropScope'
import { STRIP_PANEL_DROP_ID } from './resolveDrop'

export type Direction = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
const DIRECTIONS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
/** Targets whose centres are closer than this to the lifted item count as "the same place". */
const SAME_PLACE_EPSILON_PX = 1
/** A target ahead by no more than this is the same column/row: a block sits a few px off its cell's centre. */
const ALIGNED_TOLERANCE_PX = 4

export interface Point {
  x: number
  y: number
}
export interface TargetRect {
  id: string
  left: number
  top: number
  width: number
  height: number
}

const centerOf = (r: TargetRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
const contains = (r: TargetRect, p: Point): boolean =>
  p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height

/** Off-axis distance counts this many times more than on-axis distance, so Down prefers the cell straight below. */
const CROSS_AXIS_WEIGHT = 3

/** Distance travelled along `dir` (positive when the target is ahead) and sideways. */
function axes(dir: Direction, from: Point, to: Point): { along: number; cross: number } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dir === 'ArrowRight') return { along: dx, cross: Math.abs(dy) }
  if (dir === 'ArrowLeft') return { along: -dx, cross: Math.abs(dy) }
  if (dir === 'ArrowDown') return { along: dy, cross: Math.abs(dx) }
  return { along: -dy, cross: Math.abs(dx) }
}

/**
 * The best target centre in `dir` from `from`: ahead of it, nearest, straight lines preferred.
 * The target the item currently sits in is skipped, so the first press always leaves the origin.
 * Ties go to the smaller id (deterministic).
 */
export function pickNeighbour(dir: Direction, from: Point, targets: readonly TargetRect[]): Point | null {
  let best: { center: Point; score: number; id: string } | null = null
  for (const target of targets) {
    if (contains(target, from)) continue
    const center = centerOf(target)
    const { along, cross } = axes(dir, from, center)
    if (Math.hypot(center.x - from.x, center.y - from.y) < SAME_PLACE_EPSILON_PX || along <= ALIGNED_TOLERANCE_PX) continue
    const score = along + cross * CROSS_AXIS_WEIGHT
    if (!best || score < best.score || (score === best.score && target.id < best.id)) {
      best = { center, score, id: target.id }
    }
  }
  return best ? best.center : null
}

/** Arrow keys jump to the nearest drop target in that direction instead of nudging by pixels. */
export const jumpToNeighbourTarget: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (!DIRECTIONS.includes(event.code) || !context.collisionRect) return undefined
  event.preventDefault()
  const rect = context.collisionRect
  const from: Point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  const targets: TargetRect[] = []
  for (const container of scopeToOpenPanel(context.droppableContainers.getEnabled())) {
    if (container.id === STRIP_PANEL_DROP_ID) continue
    const r = context.droppableRects.get(container.id)
    if (r) targets.push({ id: String(container.id), left: r.left, top: r.top, width: r.width, height: r.height })
  }
  const next = pickNeighbour(event.code as Direction, from, targets)
  return next ? { x: currentCoordinates.x + next.x - from.x, y: currentCoordinates.y + next.y - from.y } : undefined
}
