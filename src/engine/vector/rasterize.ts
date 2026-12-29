import type { Point, Shape } from '../../core/model'
import { flatten, outline } from './geometry'

const samples = 8

interface Edge {
  start: number
  end: number
  x: number
  step: number
  direction: number
}

// Half-open edge ranges include either the start or end of a shared vertex.
function edgesOf(contours: Iterable<Point[]>, height: number): Edge[] {
  const edges: Edge[] = []
  for (const path of contours) {
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
      const a = path[j]
      const b = path[i]
      const start = Math.max(0, Math.ceil(Math.min(a.y, b.y) * samples - 0.5))
      const end = Math.min(height * samples, Math.ceil(Math.max(a.y, b.y) * samples - 0.5))
      if (end <= start) continue
      const step = (b.x - a.x) / ((b.y - a.y) * samples)
      const x = a.x + (start + 0.5 - a.y * samples) * step
      edges.push({ start, end, step, x, direction: a.y < b.y ? 1 : -1 })
    }
  }
  return edges.sort((a, b) => a.start - b.start)
}

function draw(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  contours: Iterable<Point[]>,
  color: string,
) {
  const edges = edgesOf(contours, height)
  if (!edges.length) return
  const rgb = parseInt(color.slice(1), 16)
  const red = rgb >> 16
  const green = (rgb >> 8) & 255
  const blue = rgb & 255
  const active: Edge[] = []
  const changes = new Float64Array(width + 2)
  let next = 0
  let left = width
  let right = 0

  // Difference encoding integrates exact horizontal coverage, even for
  // subpixel spans. Interior pixels are touched once per output row.
  function change(x: number, amount: number) {
    const i = Math.floor(x)
    const f = x - i
    changes[i] += (1 - f) * amount
    changes[i + 1] += f * amount
  }

  for (let row = edges[0].start; row < height * samples; row++) {
    let count = 0
    for (const edge of active) {
      if (edge.end > row) active[count++] = edge
    }
    active.length = count
    while (next < edges.length && edges[next].start === row) active.push(edges[next++])
    active.sort((a, b) => a.x - b.x)
    let winding = 0
    let start = 0
    for (const edge of active) {
      if (winding === 0) start = Math.max(0, edge.x)
      winding += edge.direction
      if (winding === 0) {
        const end = Math.min(width, edge.x)
        if (end > start) {
          left = Math.min(left, Math.floor(start))
          right = Math.max(right, Math.ceil(end))
          change(start, 1)
          change(end, -1)
        }
      }
      edge.x += edge.step
    }
    if ((row + 1) % samples !== 0) continue
    const origin = Math.floor(row / samples) * width
    let coverage = 0
    for (let x = left; x < right; x++) {
      coverage += changes[x]
      const i = (origin + x) * 4
      const alpha = Math.min(1, coverage / samples)
      if (alpha < 0.5 / 255) continue
      if (alpha >= 1 || !pixels[i + 3]) {
        pixels[i] = red
        pixels[i + 1] = green
        pixels[i + 2] = blue
        pixels[i + 3] = alpha * 255
      } else {
        const back = (pixels[i + 3] / 255) * (1 - alpha)
        const out = alpha + back
        pixels[i] = (red * alpha + pixels[i] * back) / out
        pixels[i + 1] = (green * alpha + pixels[i + 1] * back) / out
        pixels[i + 2] = (blue * alpha + pixels[i + 2] * back) / out
        pixels[i + 3] = out * 255
      }
    }
    changes.fill(0, left, right + 2)
    left = width
    right = 0
    if (!active.length && next === edges.length) break
  }
}

export function renderVectors(shapes: Shape[], w: number, h: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (const shape of shapes) {
    const points = flatten(shape)
    if (shape.fill && points.length >= 3) draw(pixels, w, h, [points], shape.fill)
    if (shape.stroke && shape.width > 0)
      draw(pixels, w, h, outline(points, shape.width), shape.stroke)
  }
  return pixels
}
