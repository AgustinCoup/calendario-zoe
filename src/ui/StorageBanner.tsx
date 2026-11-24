import { useState } from 'react'
import type { StorageIssue } from '../state/useItems'

const MESSAGES = {
  corrupt:
    'Los datos guardados están dañados. Hicimos una copia de respaldo. Los cambios que hagas ahora no se guardan hasta que pulses "Empezar de cero".',
  corruptNoBackup:
    'Los datos guardados están dañados y no se pudo hacer una copia de respaldo. Los cambios que hagas ahora no se guardan, y si empiezas de cero se perderán los datos ilegibles.',
  unavailable:
    'No se puede acceder al almacenamiento del navegador. Tus cambios no se guardarán.',
  quota: 'El almacenamiento está lleno. Tus últimos cambios no se guardaron.',
} as const

interface Props {
  issue: StorageIssue
  onStartFresh: () => void
  backupOk?: boolean
}

export function StorageBanner({ issue, onStartFresh, backupOk = true }: Props) {
  const [isConfirming, setIsConfirming] = useState(false)
  if (issue === null) return null
  const needsConfirm = issue === 'corrupt' && !backupOk
  const message = issue === 'corrupt' && !backupOk ? MESSAGES.corruptNoBackup : MESSAGES[issue]

  const handleClick = () => {
    if (needsConfirm && !isConfirming) {
      setIsConfirming(true)
      return
    }
    onStartFresh()
  }

  return (
    <div className="storage-banner" role="alert">
      <span>{message}</span>
      {issue === 'corrupt' && (
        <button type="button" onClick={handleClick}>
          {isConfirming ? 'Sí, borrar y empezar de cero' : 'Empezar de cero'}
        </button>
      )}
    </div>
  )
}
