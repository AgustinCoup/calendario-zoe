import type { Item } from './types'

const LONG_NOTE_THRESHOLD = 70
const MAX_EXTRA_CELLS = 2
const CHARS_PER_LINE = 30
const TASK_BASE_NEED = 1.1
const LINE_NEED = 0.75
const ROW_BASE_WEIGHT = 0.5
const ROW_NEED_FACTOR = 0.45
const EMPTY_ROW_WEIGHT = 0.45
const COL_WEIGHT_WITH_ITEMS = 1.45
const COL_WEIGHT_EMPTY = 1

export interface Layout {
  rowWeights: number[]
  colWeights: number[]
  spans: number[]
  hidden: boolean[]
}

export function estimateLines(note: string | undefined, span: number): number {
  if (!note) return 0
  return Math.max(1, Math.ceil(note.length / (CHARS_PER_LINE * span)))
}

const hasLongNote = (items: Item[]): boolean =>
  items.some((it) => (it.note?.length ?? 0) > LONG_NOTE_THRESHOLD)

function resolveSpans(cells: Item[][], cols: number) {
  const spans = cells.map(() => 1)
  const hidden = cells.map(() => false)
  cells.forEach((items, i) => {
    if (hidden[i] || !hasLongNote(items)) return
    const rowEnd = (Math.floor(i / cols) + 1) * cols
    let extra = 0
    while (extra < MAX_EXTRA_CELLS) {
      const next = i + 1 + extra
      if (next >= rowEnd || next >= cells.length || cells[next].length > 0) break
      hidden[next] = true
      extra++
    }
    spans[i] = 1 + extra
  })
  return { spans, hidden }
}

const cellNeed = (items: Item[], span: number): number =>
  items.reduce((sum, it) => sum + TASK_BASE_NEED + estimateLines(it.note, span) * LINE_NEED, 0)

function rowWeight(cells: Item[][], spans: number[], hidden: boolean[], start: number, cols: number) {
  let need = 0
  for (let i = start; i < Math.min(start + cols, cells.length); i++) {
    if (hidden[i]) continue
    need = Math.max(need, cellNeed(cells[i], spans[i]))
  }
  return need === 0 ? EMPTY_ROW_WEIGHT : ROW_BASE_WEIGHT + need * ROW_NEED_FACTOR
}

export function computeLayout(cells: Item[][], cols = 7): Layout {
  const { spans, hidden } = resolveSpans(cells, cols)
  const rowCount = Math.ceil(cells.length / cols)
  const rowWeights = Array.from({ length: rowCount }, (_, r) =>
    rowWeight(cells, spans, hidden, r * cols, cols),
  )
  const colWeights = Array.from({ length: cols }, (_, c) =>
    cells.some((items, i) => i % cols === c && items.length > 0)
      ? COL_WEIGHT_WITH_ITEMS
      : COL_WEIGHT_EMPTY,
  )
  return { rowWeights, colWeights, spans, hidden }
}
