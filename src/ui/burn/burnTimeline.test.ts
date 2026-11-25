import { ASH_MS, BURN_MS, MAX_BURN_GHOSTS, MAX_PARTICLES, collectBurnTargets, particlesPerGhost } from './burnTimeline'

const RECT = { left: 10, top: 20, width: 80, height: 24, right: 90, bottom: 44, x: 10, y: 20 } as DOMRect

function block(id: string, attr: 'data-item-id' | 'data-tray-id' = 'data-item-id') {
  const el = document.createElement('button')
  el.setAttribute(attr, id)
  el.style.background = 'rgb(53, 98, 154)'
  el.style.color = 'rgb(255, 255, 255)'
  el.textContent = `09:00 ${id}`
  el.getBoundingClientRect = () => RECT
  document.body.appendChild(el)
  return el
}
const item = (id: string) => ({ id, title: `Tarea ${id}` })

afterEach(() => {
  document.body.innerHTML = ''
})

test('the timeline constants match the spec (about 1.1 s in total, at most 60 particles)', () => {
  expect([BURN_MS, ASH_MS, MAX_BURN_GHOSTS, MAX_PARTICLES]).toEqual([600, 500, 6, 60])
})

test('captures the rect, the item title and the colours actually rendered', () => {
  const el = block('a')
  const [target] = collectBurnTargets([item('a')])
  const style = getComputedStyle(el)
  expect(target.rect).toBe(RECT)
  expect(target.snapshot).toEqual({ title: 'Tarea a', color: style.backgroundColor, textColor: style.color })
})

test('only tasks that are rendered get a ghost, in DOM order, tray chips included', () => {
  block('c', 'data-tray-id')
  block('a')
  const targets = collectBurnTargets([item('a'), item('missing'), item('c')])
  expect(targets.map((t) => t.snapshot.title)).toEqual(['Tarea c', 'Tarea a'])
})

test('animates at most six tasks: the first six in DOM order', () => {
  const ids = Array.from({ length: 9 }, (_, i) => `t${i}`)
  ids.forEach((id) => block(id))
  const targets = collectBurnTargets([...ids].reverse().map(item))
  expect(targets.map((t) => t.snapshot.title)).toEqual(ids.slice(0, MAX_BURN_GHOSTS).map((id) => `Tarea ${id}`))
})

test('a task rendered twice gets one ghost: the element acted on, else the first in DOM order', () => {
  const first = block('a')
  const second = block('a', 'data-tray-id')
  second.getBoundingClientRect = () => ({ ...RECT, left: 500 }) as DOMRect
  expect(collectBurnTargets([item('a')])).toHaveLength(1)
  expect(collectBurnTargets([item('a')])[0].rect).toBe(RECT)
  expect(collectBurnTargets([item('a')], second)[0].rect.left).toBe(500)
  expect(collectBurnTargets([item('a')], first)[0].rect).toBe(RECT)
})

test('a preferred element that is detached or belongs to another task is ignored', () => {
  block('a')
  const stray = document.createElement('button')
  expect(collectBurnTargets([item('a')], stray)).toHaveLength(1)
  const other = block('b')
  expect(collectBurnTargets([item('a')], other).map((t) => t.snapshot.title)).toEqual(['Tarea a'])
})

test('the particle budget is shared by the live ghosts and never exceeds the cap', () => {
  for (let n = 1; n <= MAX_BURN_GHOSTS; n++) expect(particlesPerGhost(n) * n).toBeLessThanOrEqual(MAX_PARTICLES)
  expect(particlesPerGhost(0)).toBeGreaterThan(0)
})
