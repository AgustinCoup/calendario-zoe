import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { FontName } from '../prefs/appearancePref'
import type { ThemeName } from '../theme/themes'
import { trapTab } from './focusTrap'

interface Props {
  theme: ThemeName
  font: FontName
  onTheme: (theme: ThemeName) => void
  onFont: (font: FontName) => void
  onClose: () => void
}

const THEME_OPTIONS: readonly { value: ThemeName; label: string }[] = [
  { value: 'forest', label: 'Bosque' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'blue', label: 'Azulado claro' },
]

const FONT_OPTIONS: readonly { value: FontName; label: string }[] = [
  { value: 'lora', label: 'Lora' },
  { value: 'literata', label: 'Literata' },
  { value: 'atkinson', label: 'Atkinson Hyperlegible' },
]

interface GroupProps<T extends string> {
  label: string
  name: string
  value: T
  options: readonly { value: T; label: string }[]
  /** Marks each option with its own value so the stylesheet can draw it in its own face (the font picker). */
  isPreview?: boolean
  onChange: (value: T) => void
}

/** Native radios: one Tab stop, the arrows move the choice within the group and each move applies at once. */
function ChoiceGroup<T extends string>({ label, name, value, options, isPreview = false, onChange }: GroupProps<T>) {
  return (
    <div className="appearance-group" role="radiogroup" aria-label={label}>
      <span className="appearance-group-label" aria-hidden="true">{label}</span>
      {options.map((o) => (
        <label key={o.value} className="appearance-choice" data-font-preview={isPreview ? o.value : undefined}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  )
}

/**
 * The appearance panel under the top bar: a non-modal dialog (the calendar stays visible, so the choice is seen at
 * once). Focus starts on the chosen theme, Tab stays inside, and Esc or "Cerrar" closes it and gives the focus back.
 */
export function AppearancePanel({ theme, font, onTheme, onFont, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const groupName = useId()

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const panel = ref.current
    panel?.querySelector<HTMLInputElement>('input:checked')?.focus()
    return () => {
      // Only take the focus back when it is still in the panel (or nowhere): a click elsewhere already moved it.
      const active = document.activeElement
      const isLost = !active || active === document.body || panel?.contains(active)
      if (isLost && opener?.isConnected) opener.focus()
    }
  }, [])

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      // The panel is the lowest layer: when the focus is in it, Esc belongs to it alone.
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Tab') trapTab(e)
  }

  return (
    <div ref={ref} className="appearance-panel" role="dialog" aria-label="Apariencia" onKeyDown={handleKeyDown}>
      <h2 className="appearance-title">Apariencia</h2>
      <ChoiceGroup label="Tema" name={`${groupName}-theme`} value={theme} options={THEME_OPTIONS} onChange={onTheme} />
      <ChoiceGroup label="Fuente" name={`${groupName}-font`} value={font} options={FONT_OPTIONS} isPreview onChange={onFont} />
      <button type="button" className="appearance-close" onClick={onClose}>Cerrar</button>
    </div>
  )
}
