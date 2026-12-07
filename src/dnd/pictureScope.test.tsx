import { DndContext, useDndContext } from '@dnd-kit/core'
import { act, render, screen } from '@testing-library/react'
import type { Item } from '../domain/types'
import { PictureScope } from './pictureScope'
import { useDropTarget } from './useDropTarget'
import { useItemDraggable } from './useItemDraggable'

const ITEM: Item = { id: 'b', title: 'Sin hora', date: '2026-12-02', folderId: 'general', done: false, createdAt: 1 }

function Day({ testId }: { testId: string }) {
  const drop = useDropTarget('day:2026-12-02')
  const drag = useItemDraggable(ITEM, 'grid')
  return <div ref={drop.ref} {...drop.attrs} data-testid={testId}><button ref={drag.ref} {...drag.bind}>b</button></div>
}

let ids: { droppables: string[]; draggables: string[] } = { droppables: [], draggables: [] }
function Probe() {
  const { droppableContainers, draggableNodes } = useDndContext() as unknown as {
    droppableContainers: Map<string, { disabled: boolean }>
    draggableNodes: Map<string, unknown>
  }
  ids = { droppables: [...droppableContainers.keys()].map(String), draggables: [...draggableNodes.keys()].map(String) }
  return null
}

const ui = (withPicture: boolean, tick: number) => (
  <DndContext>
    <Day testId="live" />
    {withPicture && (
      <PictureScope isPicture>
        <Day testId="picture" />
      </PictureScope>
    )}
    <Probe key={tick} />
  </DndContext>
)

describe('PictureScope', () => {
  it('a picture of a day is no drop target and does not take over the live day', () => {
    const view = render(ui(true, 0))
    expect(screen.getByTestId('live')).toHaveAttribute('data-drop-id', 'day:2026-12-02')
    expect(screen.getByTestId('picture')).not.toHaveAttribute('data-drop-id')
    expect(screen.getAllByRole('button', { name: 'b' })[1]).toHaveAttribute('aria-disabled', 'true')
    // The picture goes away (the slide is over): the live day and its task are still registered.
    act(() => view.rerender(ui(false, 1)))
    expect(ids.droppables).toContain('day:2026-12-02')
    expect(ids.draggables).toContain('grid-drag:b')
  })

  it('outside a picture nothing changes', () => {
    render(ui(false, 0))
    expect(ids.droppables).toEqual(['day:2026-12-02'])
    expect(ids.draggables).toEqual(['grid-drag:b'])
  })
})
