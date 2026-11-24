import type { StorageIssue } from '../state/useItems'

const MESSAGES = {
  corrupt:
    'Los datos guardados están dañados. Hicimos una copia de respaldo y no se modificarán hasta que decidas empezar de cero.',
  unavailable:
    'No se puede acceder al almacenamiento del navegador. Tus cambios no se guardarán.',
  quota: 'El almacenamiento está lleno. Tus últimos cambios no se guardaron.',
} as const

interface Props {
  issue: StorageIssue
  onStartFresh: () => void
}

export function StorageBanner({ issue, onStartFresh }: Props) {
  if (issue === null) return null
  return (
    <div className="storage-banner" role="alert">
      <span>{MESSAGES[issue]}</span>
      {issue === 'corrupt' && (
        <button type="button" onClick={onStartFresh}>
          Empezar de cero
        </button>
      )}
    </div>
  )
}
