import { POSTIT_COLORS, type PostItColor } from './types'

export const POSTIT_COLOR_LABELS: Readonly<Record<PostItColor, string>> = {
  amber: 'Color ámbar',
  moss: 'Color musgo',
  clay: 'Color arcilla',
}

interface Props { value: PostItColor; onChange: (color: PostItColor) => void }

/** Three real buttons; the pressed one is the post-it's current colour. */
export function PostItColors({ value, onChange }: Props) {
  return (
    <>
      {POSTIT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          className="postit-color"
          data-color={color}
          aria-label={POSTIT_COLOR_LABELS[color]}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
        />
      ))}
    </>
  )
}
