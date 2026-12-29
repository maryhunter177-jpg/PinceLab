import type { PathNode, Point, Shape } from '../../core/model'
import { pressureAt, slicePressure } from './pressure'

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

export function subdivide(a: PathNode, d: PathNode, t: number) {
  const b = a.out ?? a
  const c = d.in ?? d
  const ab = lerp(a, b, t)
  const bc = lerp(b, c, t)
  const cd = lerp(c, d, t)
  const left = lerp(ab, bc, t)
  const right = lerp(bc, cd, t)
  return { ab, cd, left, right, point: lerp(left, right, t) }
}

// Between consecutive roots of its derivative a polynomial is monotone.
// Bisect each sign change so folded curves can have several candidate minima.
function roots(coefficients: number[]): number[] {
  while (coefficients.length && coefficients.at(-1) === 0) coefficients.pop()
  if (coefficients.length < 2) return []
  if (coefficients.length === 2) {
    const t = -coefficients[0] / coefficients[1]
    return t > 0 && t < 1 ? [t] : []
  }
  const derivative = coefficients.slice(1).map((v, i) => v * (i + 1))
  const bounds = [0, ...roots(derivative), 1]
  const evaluate = (t: number) => coefficients.reduceRight((sum, v) => sum * t + v, 0)
  const result: number[] = []
  for (let i = 1; i < bounds.length; i++) {
    let lo = bounds[i - 1]
    let hi = bounds[i]
    const start = evaluate(lo)
    if (start === 0 && lo > 0) result.push(lo)
    if (start * evaluate(hi) >= 0) continue
    for (let step = 0; step < 48; step++) {
      const mid = (lo + hi) / 2
      if (start * evaluate(mid) > 0) lo = mid
      else hi = mid
    }
    result.push((lo + hi) / 2)
  }
  return result
}

function projections(a: PathNode, d: PathNode, p: Point): number[] {
  if (!a.out && !d.in) {
    const dx = d.x - a.x
    const dy = d.y - a.y
    const lengthSquared = dx * dx + dy * dy
    if (!lengthSquared) return [0]
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared
    return [Math.max(0, Math.min(1, t))]
  }

  // At an interior minimum, (B(t) - p) · B'(t) = 0. Form the coefficients
  // in ascending powers of t, including both ends as separate candidates.
  const b = a.out ?? a
  const c = d.in ?? d
  const axis = (k: 'x' | 'y') => [
    a[k] - p[k],
    3 * (b[k] - a[k]),
    3 * (c[k] - 2 * b[k] + a[k]),
    d[k] - 3 * c[k] + 3 * b[k] - a[k],
  ]
  const x = axis('x')
  const y = axis('y')
  const coefficients = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i <= 3; i++) {
    for (let j = 1; j <= 3; j++) {
      coefficients[i + j - 1] += j * (x[i] * x[j] + y[i] * y[j])
    }
  }
  return [0, 1, ...roots(coefficients)]
}

export function splitAt(
  shape: Shape,
  p: Point,
  tolerance: number,
): { shape: Shape; index: number } | undefined {
  const { nodes } = shape
  if (nodes.length < 2) return
  const radius = shape.stroke ? shape.width / 2 : 0
  const margin = Math.max(0, tolerance)
  let best: { i: number; t: number; distance: number; node: PathNode } | undefined
  const segments = shape.closed ? nodes.length : nodes.length - 1
  for (let i = 0; i < segments; i++) {
    const a = nodes[i]
    const d = nodes[(i + 1) % nodes.length]
    const b = a.out ?? a
    const c = d.in ?? d
    const reach = Math.min(margin + radius, best?.distance ?? Infinity)
    if (
      p.x < Math.min(a.x, b.x, c.x, d.x) - reach ||
      p.x > Math.max(a.x, b.x, c.x, d.x) + reach ||
      p.y < Math.min(a.y, b.y, c.y, d.y) - reach ||
      p.y > Math.max(a.y, b.y, c.y, d.y) + reach
    )
      continue
    for (const t of projections(a, d, p)) {
      const node = a.out || d.in ? subdivide(a, d, t).point : lerp(a, d, t)
      const distance = Math.hypot(p.x - node.x, p.y - node.y)
      const pressure = pressureAt(a, d, t)
      if (distance > margin + radius * Math.max(0, Math.min(1, pressure)) + 1e-9) continue
      if (best && best.distance <= distance) continue
      if (a.pressureStops || a.pressure !== undefined || d.pressure !== undefined)
        node.pressure = pressure
      best = { i, t, distance, node }
    }
  }
  if (!best) return
  const { i, t, node } = best
  const next = (i + 1) % nodes.length
  const a = nodes[i]
  const d = nodes[next]
  if (
    Math.hypot(node.x - a.x, node.y - a.y) < 1e-6 ||
    Math.hypot(node.x - d.x, node.y - d.y) < 1e-6
  )
    return
  const edited = nodes.slice()
  if (a.out || d.in) {
    const { ab, cd, left, right } = subdivide(a, d, t)
    if (a.out) edited[i] = { ...a, out: ab }
    if (d.in) edited[next] = { ...d, in: cd }
    node.in = left
    node.out = right
  }
  if (a.pressureStops) {
    edited[i] = { ...edited[i] }
    slicePressure(edited[i], a, 0, t)
    slicePressure(node, a, t, 1)
  }
  edited.splice(i + 1, 0, node)
  return { shape: { ...shape, nodes: edited }, index: i + 1 }
}
