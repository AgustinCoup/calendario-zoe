export type MonthKey = string // 'YYYY-MM'

/** Coordinates relative (0-1) to the calendar grid area. */
export interface Point { x: number; y: number }

export const BRUSH_COLORS = ['ink', 'red', 'moss', 'brass'] as const
export const BRUSH_WIDTHS = ['thin', 'medium', 'thick'] as const
export const POSTIT_COLORS = ['amber', 'moss', 'clay'] as const

export type BrushColor = (typeof BRUSH_COLORS)[number]
export type BrushWidth = (typeof BRUSH_WIDTHS)[number]
export type PostItColor = (typeof POSTIT_COLORS)[number]

export interface Stroke { id: string; color: BrushColor; width: BrushWidth; points: Point[] }

export interface PostIt {
  id: string
  x: number
  y: number
  w: number
  h: number
  text: string // at most MAX_POSTIT_TEXT characters
  color: PostItColor
}

export interface MonthAnnotations { strokes: Stroke[]; postits: PostIt[] }

export type AnnotationAction =
  | { type: 'addStroke'; stroke: Stroke }
  | { type: 'removeStroke'; id: string }
  | { type: 'removeStrokes'; ids: string[] }
  | { type: 'addPostIt'; postit: PostIt }
  | { type: 'updatePostIt'; id: string; patch: Partial<Omit<PostIt, 'id'>> }
  | { type: 'removePostIt'; id: string }
