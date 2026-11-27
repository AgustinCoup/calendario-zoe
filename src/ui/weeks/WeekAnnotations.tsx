import { useEffect, useMemo, useState } from 'react'
import { AnnotationLayer } from '../../annotations/AnnotationLayer'
import type { AnnotationStorage } from '../../annotations/annotationStorage'
import { DEFAULT_TOOL } from '../../annotations/brush'
import type { MonthAnnotations, MonthKey } from '../../annotations/types'
import type { DateKey } from '../../domain/types'

interface Props {
  storage: AnnotationStorage
  /** The days on screen: the annotations of every month they touch are drawn (two at most for three weeks). */
  days: readonly DateKey[]
}

const noop = () => {}

/** The saved annotations of each given month that has any; unreadable or missing months draw nothing. */
function useSavedAnnotations(storage: AnnotationStorage, months: readonly MonthKey[]) {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    // Another tab wrote a note: read it again.
    const onStorage = () => setRevision((n) => n + 1)
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const key = months.join(',')
  return useMemo(() => {
    void revision
    return key
      .split(',')
      .map((month) => ({ month, result: storage.load(month) }))
      .flatMap(({ month, result }) => {
        const data: MonthAnnotations | null = result.status === 'ok' ? result.data : null
        return data && (data.strokes.length > 0 || data.postits.length > 0) ? [{ month, data }] : []
      })
  }, [storage, key, revision])
}

/**
 * Week views show the notes read-only and faint, one layer per visible month. A note keeps the relative place it
 * has in the month grid, over the whole week area: the weeks are rows of another geometry, so it does not follow
 * its date. The picture is decoration for sighted users (aria-hidden); the notes are edited and read in the month.
 */
export function WeekAnnotations({ storage, days }: Props) {
  const months = useMemo(() => [...new Set(days.map((d) => d.slice(0, 7)))], [days])
  const saved = useSavedAnnotations(storage, months)
  return (
    <>
      {saved.map(({ month, data }) => (
        <div key={month} className="week-annotations" aria-hidden="true" inert>
          <AnnotationLayer annotations={data} mode={false} tool={DEFAULT_TOOL} monthKey={month} dispatch={noop} />
        </div>
      ))}
    </>
  )
}
