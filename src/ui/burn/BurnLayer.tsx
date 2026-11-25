import { createPortal } from 'react-dom'
import { BurnGhost } from './BurnGhost'
import type { Announcement, BurnGhostState } from './useBurnQueue'

interface Props {
  ghosts: readonly BurnGhostState[]
  announcement: Announcement
  onDone: (key: number) => void
}

/** The polite live region for deletions, plus the ghosts as a portal child of <body> (never in the app flow). */
export function BurnLayer({ ghosts, announcement, onDone }: Props) {
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-label="Tareas eliminadas">
        {announcement.text && <span key={announcement.n}>{announcement.text}</span>}
      </div>
      {createPortal(
        ghosts.map((g) => (
          <BurnGhost key={g.key} rect={g.rect} snapshot={g.snapshot} liveGhosts={ghosts.length} onDone={() => onDone(g.key)} />
        )),
        document.body,
      )}
    </>
  )
}
