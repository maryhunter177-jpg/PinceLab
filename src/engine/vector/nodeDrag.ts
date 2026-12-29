import type { PathNode, Point, Shape } from '../../core/model'
import { splitAt } from './edit'
import { hitShape } from './geometry'

type Part = 'node' | 'in' | 'out'
type Target = { shape: Shape; index: number; part: Part; inserted: boolean }

function control(shape: Shape, p: Point, radius: number, handles: boolean) {
  let hit: Target | undefined
  for (const [index, node] of shape.nodes.entries()) {
    for (const part of ['node', 'in', 'out'] as const) {
      const candidate = part === 'node' ? node : handles && node[part]
      if (!candidate) continue
      const distance = Math.hypot(p.x - candidate.x, p.y - candidate.y)
      if (distance < radius) {
        hit = { shape, index, part, inserted: false }
        radius = distance
      }
    }
  }
  return hit
}

export function nodeTarget(
  shapes: Shape[],
  selected: Shape | null,
  p: Point,
  radius: number,
): Target | undefined {
  const visible = selected && control(selected, p, radius, true)
  if (visible) return visible
  const hit = hitShape(shapes, p, radius)
  if (!hit) return
  const anchor = control(hit, p, radius, false)
  if (anchor) return anchor
  const split = splitAt(hit, p, radius)
  if (split) return { ...split, part: 'node', inserted: true }
}

// A Ctrl drag on a corner creates a tangent parallel to the chord between neighbours.
function smoothCorner(shape: Shape, index: number, node: PathNode) {
  const { nodes, closed } = shape
  const before = nodes[index - 1] ?? (closed && nodes.at(-1))
  const after = nodes[index + 1] ?? (closed && nodes[0])
  if (!before || !after || node.in || node.out) return node
  const dx = after.x - before.x
  const dy = after.y - before.y
  const length = Math.hypot(dx, dy)
  if (!length) return node
  const handle = (other: Point, sign: number) => {
    const k = (sign * Math.hypot(node.x - other.x, node.y - other.y)) / (3 * length)
    return { x: node.x + dx * k, y: node.y + dy * k }
  }
  return { ...node, in: handle(before, -1), out: handle(after, 1) }
}

export function dragNode(target: Target, start: Point, end: Point, smooth: boolean): Shape {
  const { shape, index, part } = target
  const nodes = shape.nodes.slice()
  const node = nodes[index]
  const translate = (p: Point) => ({ ...p, x: p.x + (end.x - start.x), y: p.y + (end.y - start.y) })
  if (part === 'node') {
    const moved: PathNode = translate(node)
    if (node.in) moved.in = translate(node.in)
    if (node.out) moved.out = translate(node.out)
    nodes[index] = smooth ? smoothCorner(shape, index, moved) : moved
  } else nodes[index] = { ...node, [part]: translate(node[part]!) }
  return { ...shape, nodes }
}
