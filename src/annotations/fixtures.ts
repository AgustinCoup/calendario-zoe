import type { PostIt, Stroke } from './types'

export function makeStroke(id = 's1', pointCount = 3, overrides: Partial<Stroke> = {}): Stroke {
  const points = Array.from({ length: pointCount }, (_, i) => ({
    x: (i % 100) / 100,
    y: ((i * 7) % 100) / 100,
  }))
  return { id, color: 'ink', width: 'medium', points, ...overrides }
}

export function makePostIt(id = 'p1', overrides: Partial<PostIt> = {}): PostIt {
  return { id, x: 0.2, y: 0.3, w: 0.2, h: 0.15, text: 'hola', color: 'amber', ...overrides }
}
