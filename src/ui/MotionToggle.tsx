import { useState } from 'react'
import { currentMotionPref, applyMotionPref, nextMotionPref, saveMotionPref } from '../prefs/motion'
import type { MotionPref } from '../prefs/motion'

const STATE_WORD: Record<MotionPref, string> = { system: 'sistema', on: 'activadas', off: 'desactivadas' }
const STATE_GLYPH: Record<MotionPref, string> = { system: '◐', on: '▶', off: '■' }

const nameOf = (pref: MotionPref) => `Animaciones: ${STATE_WORD[pref]}`

/** One button that cycles the three states; a polite live region announces the new one (a changed label alone is not). */
export function MotionToggle() {
  const [pref, setPref] = useState<MotionPref>(currentMotionPref)
  const [announcement, setAnnouncement] = useState('')

  const cycle = () => {
    const next = nextMotionPref(pref)
    applyMotionPref(next)
    saveMotionPref(next)
    setPref(next)
    setAnnouncement(nameOf(next))
  }

  return (
    <>
      <button
        type="button"
        className="motion-toggle"
        aria-label={nameOf(pref)}
        title={`${nameOf(pref)} (clic para cambiar)`}
        onClick={cycle}
      >
        <span aria-hidden="true">{STATE_GLYPH[pref]}</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </>
  )
}
