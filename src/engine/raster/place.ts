import type { ImageSource, Placement } from '../../core/actions'
import { createLayer, list, type Snapshot } from '../../core/document'
import { validSize, maxBytes, type Project } from '../../core/model'

export const maxArea = 32 * 1024 * 1024
export function validateDimensions(w: number, h: number) {
  if (!validSize(w, h) || w * h > maxArea) throw Error('imageLimit')
}

// Precompute a one-dimensional filter for each visible row and column.
// Integrate a pixel footprint when reducing and interpolate when magnifying.
function axis(first: number, last: number, origin: number, length: number, source: number) {
  const scale = source / length
  const filters: { offset: number; weights: Float64Array }[] = []
  for (let i = first; i < last; i++) {
    const low = (i - origin) * scale
    if (scale <= 1) {
      const at = Math.min(source - 1, Math.max(0, low + scale * 0.5 - 0.5))
      const offset = Math.floor(at)
      filters.push({
        offset,
        weights:
          at === offset ? Float64Array.of(1) : Float64Array.of(1 - (at - offset), at - offset),
      })
    } else {
      const high = Math.min(source, low + scale)
      const offset = Math.floor(low)
      const weights = new Float64Array(Math.ceil(high) - offset)
      for (let p = 0; p < weights.length; p++)
        weights[p] = (Math.min(high, offset + p + 1) - Math.max(low, offset + p)) / scale
      filters.push({ offset, weights })
    }
  }
  return filters
}
function render(source: ImageSource, p: Placement, dest: Uint8ClampedArray, w: number, h: number) {
  const x0 = Math.max(p.x, 0),
    x1 = Math.min(p.x + p.width, w),
    y0 = Math.max(p.y, 0),
    y1 = Math.min(p.y + p.height, h)
  const data = source.pixels
  if (source.width === p.width && source.height === p.height) {
    for (let y = y0; y < y1; y++) {
      const start = ((y - p.y) * source.width + x0 - p.x) * 4
      dest.set(data.subarray(start, start + (x1 - x0) * 4), 4 * (y * w + x0))
    }
    return
  }
  const cols = axis(x0, x1, p.x, p.width, source.width)
  const rows = axis(y0, y1, p.y, p.height, source.height)
  for (let y = y0; y < y1; y++) {
    const row = rows[y - y0]
    for (let x = x0; x < x1; x++) {
      const column = cols[x - x0]
      let a = 0,
        r = 0,
        g = 0,
        b = 0
      for (let j = 0; j < row.weights.length; j++) {
        let src = ((row.offset + j) * source.width + column.offset) * 4
        for (let i = 0; i < column.weights.length; i++, src += 4) {
          const weight = data[src + 3] * column.weights[i] * row.weights[j]
          a += weight
          r += data[src] * weight
          g += data[src + 1] * weight
          b += data[src + 2] * weight
        }
      }
      if (a > 0) {
        const k = 4 * (y * w + x)
        dest[k] = r / a
        dest[k + 1] = g / a
        dest[k + 2] = b / a
        dest[k + 3] = a
      }
    }
  }
}

// Import above the whole composition, even if a locked folder is active.
// Validate the full allocation first and commit both layers in one history step.
export function placeImage(
  doc: Project,
  image: ImageSource,
  p: Placement,
  drawName: string,
): Snapshot {
  const { width: w, height: h } = doc
  validateDimensions(image.width, image.height)
  if (
    !(image.pixels instanceof Uint8ClampedArray) ||
    image.pixels.length !== image.width * image.height * 4 ||
    ![p.x, p.y, p.width, p.height].every(Number.isSafeInteger) ||
    p.width < 1 ||
    p.height < 1 ||
    p.width > 81920 ||
    p.height > 81920 ||
    p.x >= w ||
    p.y >= h ||
    p.x + p.width <= 0 ||
    p.y + p.height <= 0 ||
    !(p.opacity >= 0 && p.opacity <= 1)
  )
    throw Error('badImage')
  const existing = list(doc.layers)
  const count = p.trace ? 2 : 1
  if (
    existing.length + count > 128 ||
    (existing.filter((l) => l.type === 'raster').length + count) * w * h * 4 > maxBytes
  )
    throw Error('limit')
  const reference = createLayer('raster', image.name.slice(0, 200), w, h)
  reference.opacity = p.opacity
  render(image, p, reference.pixels!, w, h)
  const layers = [...doc.layers, reference]
  if (p.trace) layers.push(createLayer('raster', drawName, w, h))
  return { doc: { ...doc, layers }, active: layers[layers.length - 1].id }
}
