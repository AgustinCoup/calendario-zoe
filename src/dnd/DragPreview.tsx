import type { Item } from '../domain/types'
import { folderSurface } from '../ui/folderColors'
import { useFolders } from '../ui/FoldersContext'

/** What follows the pointer: the item's title on its folder colour (always rendered as text). */
export function DragPreview({ item }: { item: Item }) {
  return (
    <div className="drag-preview" data-testid="drag-preview" style={folderSurface(item, useFolders())}>
      {item.start && <em>{item.start}</em>}
      {item.title}
    </div>
  )
}
