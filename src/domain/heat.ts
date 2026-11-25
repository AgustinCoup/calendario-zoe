/** Pending-task counts and the body (0..1: how far a cell moves from parchment toward its tone) each one gives. */
const BODY_CURVE: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0.25],
  [2, 0.45],
  [4, 0.7],
  [6, 1],
]

/** Body of a cell for its number of pending tasks: monotone, interpolated between the anchors, 1 from 6 on. */
export function loadBody(pendingCount: number): number {
  const last = BODY_CURVE[BODY_CURVE.length - 1]
  if (pendingCount >= last[0]) return last[1]
  if (pendingCount <= 0) return 0
  const i = BODY_CURVE.findIndex(([n]) => pendingCount <= n)
  const [n0, v0] = BODY_CURVE[i - 1]
  const [n1, v1] = BODY_CURVE[i]
  return v0 + ((v1 - v0) * (pendingCount - n0)) / (n1 - n0)
}
