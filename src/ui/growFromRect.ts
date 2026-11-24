const px = (n: number) => `${Math.round(n * 100) / 100}px`

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max)

/** `inset(top right bottom left)` that shows exactly the part of `target` covered by `origin`. */
export function insetOf(origin: DOMRect, target: DOMRect): string {
  const top = clamp(origin.top - target.top, target.height)
  const left = clamp(origin.left - target.left, target.width)
  const right = clamp(target.right - origin.right, target.width)
  const bottom = clamp(target.bottom - origin.bottom, target.height)
  return `inset(${px(top)} ${px(right)} ${px(bottom)} ${px(left)})`
}

/** Clip-paths for the grow animation: the panel is revealed from the cell rect outwards, never scaled. */
export function growFromRect(origin: DOMRect, target: DOMRect): { from: string; to: string } {
  return { from: insetOf(origin, target), to: 'inset(0px 0px 0px 0px)' }
}
