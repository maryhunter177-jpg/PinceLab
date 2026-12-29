import type { PathNode, Point, Shape } from '../../core/model'
import { subdivide } from './edit'

type Style = Pick<Shape, 'stroke' | 'fill' | 'width'>
const kappa = (4 * (Math.SQRT2 - 1)) / 3

export function makeShape(
  tool: 'line' | 'rectangle' | 'ellipse',
  a: Point,
  b: Point,
  style: Style,
): Shape {
  const id = crypto.randomUUID()
  const start = { x: a.x, y: a.y }
  const end = { x: b.x, y: b.y }
  if (tool === 'line') {
    return { ...style, id, nodes: [start, end], closed: false, fill: null }
  }
  if (tool === 'rectangle') {
    const nodes = [start, { x: b.x, y: a.y }, end, { x: a.x, y: b.y }]
    return { ...style, id, nodes, closed: true }
  }
  const cx = (a.x + b.x) / 2
  const cy = (a.y + b.y) / 2
  const dx = (b.x - cx) * kappa
  const dy = (b.y - cy) * kappa
  const nodes: PathNode[] = [
    { x: cx, y: a.y, in: { x: cx - dx, y: a.y }, out: { x: cx + dx, y: a.y } },
    { x: b.x, y: cy, in: { x: b.x, y: cy - dy }, out: { x: b.x, y: cy + dy } },
    { x: cx, y: b.y, in: { x: cx + dx, y: b.y }, out: { x: cx - dx, y: b.y } },
    { x: a.x, y: cy, in: { x: a.x, y: cy + dy }, out: { x: a.x, y: cy - dy } },
  ]
  return { ...style, id, nodes, closed: true }
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function distanceSquared(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2
}

// Split by de Casteljau until both controls lie within 1/8 px of the chord.
// Distance to the finite segment also catches collinear handles overshooting it.
function cubic(output: Point[], a: Point, b: Point, c: Point, d: Point, depth: number) {
  if (depth >= 12 || Math.max(distanceSquared(b, a, d), distanceSquared(c, a, d)) <= 1 / 64) {
    output.push(d)
    return
  }
  const ab = midpoint(a, b)
  const bc = midpoint(b, c)
  const cd = midpoint(c, d)
  const abc = midpoint(ab, bc)
  const bcd = midpoint(bc, cd)
  const m = midpoint(abc, bcd)
  m.pressure = ((a.pressure ?? 1) + (d.pressure ?? 1)) / 2
  cubic(output, a, ab, abc, m, depth + 1)
  cubic(output, m, bcd, cd, d, depth + 1)
}

// Temporary pieces for drawing and erasing. The editable path stays unchanged.
export function* pressurePieces(start: PathNode, end: PathNode) {
  let a = start
  let d = end
  let from = 0
  for (const { t, pressure } of start.pressureStops ?? []) {
    const u = (t - from) / (1 - from)
    if (a.out || d.in) {
      const split = subdivide(a, d, u)
      const mid = { ...split.point, pressure }
      yield { a: { ...a, out: split.ab }, d: { ...mid, in: split.left }, from, to: t }
      a = { ...mid, out: split.right }
      d = { ...d, in: split.cd }
    } else {
      const mid: PathNode = { x: a.x + u * (d.x - a.x), y: a.y + u * (d.y - a.y), pressure }
      yield { a, d: mid, from, to: t }
      a = mid
    }
    from = t
  }
  yield { a, d, from, to: 1 }
}

export function flatten({ nodes, closed }: Shape): Point[] {
  if (!nodes.length) return []
  const points: Point[] = [nodes[0]]
  for (let i = 1; i < nodes.length + Number(closed); i++) {
    const a = nodes[i - 1]
    const b = nodes[i % nodes.length]
    if (a.pressureStops) {
      for (const { a: start, d: end } of pressurePieces(a, b)) {
        if (start.out || end.in) cubic(points, start, start.out ?? start, end.in ?? end, end, 0)
        else points.push(end)
      }
    } else if (a.out || b.in) cubic(points, a, a.out ?? a, b.in ?? b, b, 0)
    else points.push(b)
  }
  return points
}

// Stroke geometry is the union of round nodes and their common tangents.
// Each contour has the same winding so overlapping segments stay opaque.
export function* outline(points: Point[], width: number): Generator<Point[]> {
  const radius = (p: Point) => (width * Math.min(1, Math.max(0, p.pressure ?? 1))) / 2
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const r = radius(a)
    if (r > 0 && (i === 0 || a !== points[0])) {
      const steps = Math.min(
        128,
        Math.max(12, Math.ceil(Math.PI / Math.acos(1 - Math.min(1, 0.06 / r)))),
      )
      const disk: Point[] = []
      for (let j = 0; j < steps; j++) {
        const angle = (j * 2 * Math.PI) / steps
        disk.push({ x: a.x + r * Math.cos(angle), y: a.y + r * Math.sin(angle) })
      }
      yield disk
    }
    const b = points[i + 1]
    if (!b) break
    const s = radius(b)
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    if (distance <= Math.abs(r - s) || !(r + s)) continue
    const ux = (b.x - a.x) / distance
    const uy = (b.y - a.y) / distance
    const slope = (r - s) / distance
    const side = Math.sqrt(1 - slope * slope)
    const tangent = (p: Point, size: number, sign: number) => ({
      x: p.x + size * (slope * ux - sign * side * uy),
      y: p.y + size * (slope * uy + sign * side * ux),
    })
    yield [tangent(a, r, -1), tangent(b, s, -1), tangent(b, s, 1), tangent(a, r, 1)]
  }
}

function contains(points: Point[], p: Point): boolean {
  let winding = 0
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j]
    const b = points[i]
    if (a.y > p.y === b.y > p.y) continue
    const x = a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)
    if (x > p.x) winding += a.y < b.y ? 1 : -1
  }
  return winding !== 0
}

// Minimize squared distance to the segment minus its varying squared radius.
// Unlike a scaled pressure curve, the pick tolerance is constant at both ends.
function touchesStroke(points: Point[], width: number, p: Point, tolerance: number) {
  const radius = (node: Point) =>
    (Math.min(1, Math.max(0, node.pressure ?? 1)) * width) / 2 + tolerance
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[i + 1]
    const r = radius(a)
    const x = p.x - a.x
    const y = p.y - a.y
    if (x * x + y * y <= r * r) return true
    if (!b) break
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dr = radius(b) - r
    const denominator = dx * dx + dy * dy - dr * dr
    if (denominator <= 0) continue
    const t = (x * dx + y * dy + r * dr) / denominator
    if (t > 0 && t < 1 && (x - t * dx) ** 2 + (y - t * dy) ** 2 <= (r + t * dr) ** 2) return true
  }
  return false
}

export function hitShape(shapes: Shape[], p: Point, tolerance: number): Shape | undefined {
  const limit = Math.max(0, tolerance) ** 2
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i]
    const points = flatten(shape)
    if (shape.fill && contains(points, p)) return shape
    if (shape.stroke && shape.width > 0) {
      if (touchesStroke(points, shape.width, p, Math.max(0, tolerance))) return shape
    } else if (shape.fill && points.length > 2) {
      for (let k = 0; k < points.length; k++) {
        if (distanceSquared(p, points[k], points[(k + 1) % points.length]) <= limit) return shape
      }
    }
  }
  return undefined
}
