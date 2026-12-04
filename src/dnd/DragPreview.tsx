import type { Item } from '../domain/types'
import { folderSurface } from '../ui/folderColors'
import { useFolders } from '../ui/FoldersContext'
import { useThemeColors } from '../theme/ThemeContext'
import { describeWeekTarget } from './announcements'
import type { WeekTarget } from './timeDrop'

/** What follows the pointer: the item's title on its folder colour (always rendered as text), and in the weeks the day and hour it would land on. */
export function DragPreview({ item, target = null }: { item: Item; target?: WeekTarget | null }) {
  return (
    <div className={`drag-preview${target ? ' with-target' : ''}`} data-testid="drag-preview" style={folderSurface(item, useFolders(), useThemeColors())}>
      <span className="drag-title">
        {item.start && <em>{item.start}</em>}
        {item.title}
      </span>
      {target && <small className="drag-target">{describeWeekTarget(target)}</small>}
    </div>
  )
}
