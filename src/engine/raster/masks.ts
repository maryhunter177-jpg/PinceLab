import type { Point } from '../../core/model'

/** Scanline flood, comparing to the seed (never to the last visited pixel).
 * Store one seed per connected run, rather than one stack entry per pixel.
 */
export function floodMask(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  point: Point,
  tolerance: number,
): Uint8Array {
  const mask = new Uint8Array(w * h)
  const x = Math.floor(point.x)
  const y = Math.floor(point.y)
  if (!(x >= 0 && x < w && y >= 0 && y < h)) return mask
  const seed = y * w + x
  const r = pixels[seed * 4]
  const g = pixels[seed * 4 + 1]
  const b = pixels[seed * 4 + 2]
  const a = pixels[seed * 4 + 3]
  const limit = Math.max(0, Math.min(255, Math.round(tolerance) || 0))
  if (limit === 255) return mask.fill(255)

  function matches(index: number) {
    if (mask[index]) return false
    const offset = index * 4
    const alpha = pixels[offset + 3]
    if (Math.abs(alpha - a) > limit) return false
    // Invisible RGB must never split a transparent region.
    return (
      a === 0 ||
      alpha === 0 ||
      (Math.abs(pixels[offset] - r) <= limit &&
        Math.abs(pixels[offset + 1] - g) <= limit &&
        Math.abs(pixels[offset + 2] - b) <= limit)
    )
  }

  const stack = [seed]
  while (stack.length) {
    const origin = stack.pop()!
    if (mask[origin]) continue
    const row = origin - (origin % w)
    let left = origin
    while (left > row && matches(left - 1)) left--
    let right = origin + 1
    while (right < row + w && matches(right)) right++
    mask.fill(255, left, right)
    for (let delta = -w; delta <= w; delta += 2 * w) {
      if (row + delta < 0 || row + delta >= mask.length) continue
      let inRun = false
      for (let i = left + delta; i < right + delta; i++) {
        const inside = matches(i)
        if (!inRun && inside) stack.push(i)
        inRun = inside
      }
    }
  }
  return mask
}

interface Edge {
  start: number
  stop: number
  x: number
  slope: number
}

/** Closed, even-odd lasso sampled at pixel centers. Horizontal edges contribute
 * no intersections. Upper endpoints are included and lower ones excluded.
 */
export function shapeMask(w: number, h: number, points: Point[], lasso: boolean): Uint8Array {
  const mask = new Uint8Array(w * h)
  if (points.length < (lasso ? 3 : 2)) return mask
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return mask
  if (!lasso) {
    const a = points[0]
    const b = points[points.length - 1]
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x)))
    const right = Math.min(w, Math.ceil(Math.max(a.x, b.x)))
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y)))
    const bottom = Math.min(h, Math.ceil(Math.max(a.y, b.y)))
    if (left < right) {
      for (let y = top; y < bottom; y++) mask.fill(255, y * w + left, y * w + right)
    }
    return mask
  }

  const edges: Edge[] = []
  for (let i = 0; i < points.length; i++) {
    let a = points[i]
    let b = points[(i + 1) % points.length]
    if (a.y > b.y) [a, b] = [b, a]
    const start = Math.max(0, Math.ceil(a.y - 0.5))
    const stop = Math.min(h, Math.ceil(b.y - 0.5))
    if (start >= stop) continue
    const slope = (b.x - a.x) / (b.y - a.y)
    edges.push({ start, stop, slope, x: a.x + (start + 0.5 - a.y) * slope })
  }
  edges.sort((a, b) => a.start - b.start)
  let next = 0
  const active: Edge[] = []
  for (let y = edges[0]?.start ?? h; y < h; y++) {
    while (next < edges.length && edges[next].start === y) active.push(edges[next++])
    active.sort((a, b) => a.x - b.x)
    for (let i = 1; i < active.length; i += 2) {
      const left = Math.max(0, Math.ceil(active[i - 1].x - 0.5))
      const right = Math.min(w, Math.ceil(active[i].x - 0.5))
      if (left < right) mask.fill(255, y * w + left, y * w + right)
    }
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].stop === y + 1) active.splice(i, 1)
      else active[i].x += active[i].slope
    }
    if (!active.length && next === edges.length) break
  }
  return mask
}
