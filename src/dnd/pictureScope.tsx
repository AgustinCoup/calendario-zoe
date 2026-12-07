import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

/**
 * A picture of a page (the outgoing month or weeks of a slide, or the neighbour a trackpad gesture reveals) shows
 * the same days and tasks as the live page. dnd-kit keys targets and draggables by id, so a picture would take the
 * live page's entries over and, once it unmounts, delete them. Inside a picture they get their own ids, disabled.
 */
const PictureContext = createContext(false)

const PICTURE_PREFIX = 'picture:'

export function PictureScope({ isPicture, children }: { isPicture: boolean; children: ReactNode }) {
  return <PictureContext.Provider value={isPicture}>{children}</PictureContext.Provider>
}

/** True inside a picture: drag and drop wiring must stay out of the live page's way. */
export const useIsPicture = () => useContext(PictureContext)

/** The id a drop target or draggable registers under: its own, or a picture's, which never collides with it. */
export const scopedDndId = (id: string, isPicture: boolean) => (isPicture ? `${PICTURE_PREFIX}${id}` : id)
