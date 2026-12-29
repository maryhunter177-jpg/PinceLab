import type { PathNode, Point, Shape } from '../../core/model'
import { hitShape, pressurePieces } from './geometry'
import { pressureAt, slicePressure } from './pressure'

type Interval = { from: number; to: number }

function mix(a: Point, b: Point, t = 0.5): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

// The swept disk is convex. A control hull wholly inside it can be removed
// in one step. A separating tangent proves a miss. Only ambiguous intervals
// need subdivision, including multiple crossings of a single Bézier.
function capsule(start: Point, end: Point, radius: number) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  const left = Math.min(start.x, end.x) - radius
  const right = Math.max(start.x, end.x) + radius
  const top = Math.min(start.y, end.y) - radius
  const bottom = Math.max(start.y, end.y) + radius
  // Reject distant objects before flattening fills or allocating per-edge controls.
  function overlaps(nodes: PathNode[], reach: number) {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of nodes) {
      minX = Math.min(minX, p.x, p.in?.x ?? p.x, p.out?.x ?? p.x)
      minY = Math.min(minY, p.y, p.in?.y ?? p.y, p.out?.y ?? p.y)
      maxX = Math.max(maxX, p.x, p.in?.x ?? p.x, p.out?.x ?? p.x)
      maxY = Math.max(maxY, p.y, p.in?.y ?? p.y, p.out?.y ?? p.y)
      if (
        maxX >= left - reach &&
        minX <= right + reach &&
        maxY >= top - reach &&
        minY <= bottom + reach
      )
        return true
    }
    return false
  }
  function project(p: Point) {
    if (!lengthSquared) return start
    const t = ((p.x - start.x) * dx + (p.y - start.y) * dy) / lengthSquared
    return t <= 0 ? start : t >= 1 ? end : mix(start, end, t)
  }
  function inside(p: Point, r: number) {
    const q = project(p)
    return (p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= (r + radius) ** 2
  }
  function clip(
    cuts: Interval[],
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    r0: number,
    r1: number,
    from: number,
    to: number,
    depth: number,
  ) {
    const reach = Math.max(r0, r1)
    if (
      Math.max(a.x, b.x, c.x, d.x) <= left - reach ||
      Math.min(a.x, b.x, c.x, d.x) >= right + reach ||
      Math.max(a.y, b.y, c.y, d.y) <= top - reach ||
      Math.min(a.y, b.y, c.y, d.y) >= bottom + reach
    )
      return
    // Convert linearly interpolated pressure to cubic control radii.
    const rb = (2 * r0 + r1) / 3
    const rc = (r0 + 2 * r1) / 3
    const mid = mix(a, d)
    const q = project(mid)
    const nx = mid.x - q.x
    const ny = mid.y - q.y
    const length = Math.hypot(nx, ny)
    const outside = (p: Point, r: number) =>
      (p.x - q.x) * nx + (p.y - q.y) * ny >= (radius + r - 1e-10) * length
    if (length && outside(a, r0) && outside(b, rb) && outside(c, rc) && outside(d, r1)) return
    if (depth >= 30 || (inside(a, r0) && inside(d, r1) && inside(b, rb) && inside(c, rc))) {
      const previous = cuts.at(-1)
      if (previous?.to === from) previous.to = to
      else cuts.push({ from, to })
      return
    }
    const ab = mix(a, b)
    const bc = mix(b, c)
    const cd = mix(c, d)
    const abc = mix(ab, bc)
    const bcd = mix(bc, cd)
    const center = mix(abc, bcd)
    const t = (from + to) / 2
    const r = (r0 + r1) / 2
    clip(cuts, a, ab, abc, center, r0, r, from, t, depth + 1)
    clip(cuts, center, bcd, cd, d, r, r1, t, to, depth + 1)
  }
  return { clip, inside, overlaps }
}

// Rebuild surviving ranges from the original curve, never from tessellated
// points. The cubic blossom evaluated at (u,u,v) and (u,v,v) gives the two
// handles of the exact subcurve [u,v].
function fragment(nodes: PathNode[], from: number, to: number) {
  const result: PathNode[] = []
  for (let i = Math.floor(from); i < to; i++) {
    const a = nodes[i % nodes.length]
    const d = nodes[(i + 1) % nodes.length]
    const u = Math.max(0, from - i)
    const v = Math.min(1, to - i)
    if (u === 0 && v === 1) {
      if (!result.length) {
        const start = { ...a }
        delete start.in
        result.push(start)
      } else {
        if (a.out) result[result.length - 1].out = a.out
        if (a.pressureStops) result[result.length - 1].pressureStops = a.pressureStops
      }
      const end = { ...d }
      delete end.out
      delete end.pressureStops
      result.push(end)
      continue
    }
    const b = a.out ?? a
    const c = d.in ?? d
    function blossom(s: number, t: number, w: number) {
      const ab = mix(a, b, s)
      const bc = mix(b, c, s)
      const cd = mix(c, d, s)
      return mix(mix(ab, bc, t), mix(bc, cd, t), w)
    }
    function node(t: number): PathNode {
      const p = a.out || d.in ? blossom(t, t, t) : mix(a, d, t)
      if (a.pressureStops || a.pressure !== undefined || d.pressure !== undefined)
        p.pressure = pressureAt(a, d, t)
      return p
    }
    if (!result.length) result.push(node(u))
    const first = result[result.length - 1]
    slicePressure(first, a, u, v)
    const last = node(v)
    if (a.out || d.in) {
      if (u !== 0 || a.out) first.out = blossom(u, u, v)
      if (v !== 1 || d.in) last.in = blossom(u, v, v)
    }
    result.push(last)
  }
  return result
}

export function eraseVectors(shapes: Shape[], a: Point, b: Point, radius: number): Shape[] {
  if (!(radius > 0) || !shapes.length) return shapes
  const eraser = capsule(a, b, radius)
  let output: Shape[] | undefined
  for (let k = 0; k < shapes.length; k++) {
    const shape = shapes[k]
    const { nodes, closed, fill } = shape
    const half = shape.stroke ? shape.width / 2 : 0
    if ((!half && !fill) || !eraser.overlaps(nodes, half)) {
      output?.push(shape)
      continue
    }
    const widthAt = (p: Point) => half * Math.max(0, Math.min(1, p.pressure ?? 1))
    const count = closed || fill ? nodes.length : nodes.length - 1
    const cuts: Interval[] = []
    const eraseWhole =
      (fill && hitShape([shape], a, radius)) ||
      (nodes.length === 1 && !closed && half && eraser.inside(nodes[0], widthAt(nodes[0])))
    if (!eraseWhole) {
      for (let i = 0; i < count; i++) {
        // An open filled path has an implicit straight closing edge without stroke.
        const closingFill = !closed && i === nodes.length - 1
        for (const { a: start, d: end, from, to } of pressurePieces(
          nodes[i],
          nodes[(i + 1) % nodes.length],
        )) {
          const curved = !closingFill && (start.out || end.in)
          eraser.clip(
            cuts,
            start,
            curved ? (start.out ?? start) : mix(start, end, 1 / 3),
            curved ? (end.in ?? end) : mix(start, end, 2 / 3),
            end,
            closingFill ? 0 : widthAt(start),
            closingFill ? 0 : widthAt(end),
            i + from,
            i + to,
            0,
          )
        }
        if (fill && cuts.length) break
      }
    }
    if (!eraseWhole && !cuts.length) {
      output?.push(shape)
      continue
    }
    output ??= shapes.slice(0, k)
    if (fill || eraseWhole) continue
    // For closed paths, the last surviving range wraps across node zero.
    let from = closed ? cuts[0].to : 0
    let first = true
    for (let i = closed ? 1 : 0; i <= cuts.length; i++) {
      const to = cuts[i]?.from ?? (closed ? count + cuts[0].from : count)
      if (from < to) {
        const id = first ? shape.id : crypto.randomUUID()
        output.push({ ...shape, id, closed: false, nodes: fragment(nodes, from, to) })
        first = false
      }
      from = cuts[i]?.to ?? count
    }
  }
  return output ?? shapes
}
