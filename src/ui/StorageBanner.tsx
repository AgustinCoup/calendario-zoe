import { useState } from 'react'
import type { StorageIssue } from '../state/useItems'

type Messages = Readonly<Record<'corrupt' | 'corruptNoBackup' | 'unavailable' | 'quota', string>>

/** What the warning is about: the tasks, or the drawings and post-its of the displayed month. */
export type BannerSubject = 'tareas' | 'anotaciones'

const MESSAGES: Readonly<Record<BannerSubject, Messages>> = {
  tareas: {
    corrupt:
      'Los datos guardados están dañados. Hicimos una copia de respaldo. Los cambios que hagas ahora no se guardan hasta que pulses "Empezar de cero".',
    corruptNoBackup:
      'Los datos guardados están dañados y no se pudo hacer una copia de respaldo. Los cambios que hagas ahora no se guardan, y si empiezas de cero se perderán los datos ilegibles.',
    unavailable: 'No se puede acceder al almacenamiento del navegador. Tus cambios no se guardarán.',
    quota: 'El almacenamiento está lleno. Tus últimos cambios no se guardaron.',
  },
  anotaciones: {
    corrupt:
      'Las anotaciones de este mes están dañadas. Hicimos una copia de respaldo. Los cambios que hagas ahora no se guardan hasta que pulses "Empezar de cero".',
    corruptNoBackup:
      'Las anotaciones de este mes están dañadas y no se pudo hacer una copia de respaldo. Los cambios que hagas ahora no se guardan, y si empiezas de cero se perderán las anotaciones ilegibles.',
    unavailable: 'No se puede acceder al almacenamiento del navegador. Tus anotaciones no se guardarán.',
    quota: 'El almacenamiento está lleno. Tus últimas anotaciones no se guardaron.',
  },
}

interface Props {
  issue: StorageIssue
  onStartFresh: () => void
  backupOk: boolean
  /** Defaults to the tasks. Several banners can be on screen at once, each says what it is about. */
  subject?: BannerSubject
}

export function StorageBanner({ issue, onStartFresh, backupOk, subject = 'tareas' }: Props) {
  const [isConfirming, setIsConfirming] = useState(false)
  if (issue === null) return null
  const messages = MESSAGES[subject]
  const needsConfirm = issue === 'corrupt' && !backupOk
  const message = needsConfirm ? messages.corruptNoBackup : messages[issue]

  const handleClick = () => {
    if (needsConfirm && !isConfirming) {
      setIsConfirming(true)
      return
    }
    onStartFresh()
  }

  return (
    <div className="storage-banner" role="alert" data-subject={subject}>
      <span>{message}</span>
      {issue === 'corrupt' && (
        <button type="button" onClick={handleClick}>
          {isConfirming ? 'Sí, borrar y empezar de cero' : 'Empezar de cero'}
        </button>
      )}
    </div>
  )
}
