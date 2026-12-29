import type { ImageSource, Placement } from '../../core/actions'
import { createLayer, editList, find, list, type Snapshot } from '../../core/document'
import { validSize, maxBytes, type Project, type Layer } from '../../core/model'
import { paint, type RGB } from './color'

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
function emptyDefault(layer: Layer) {
  if (layer.opacity !== 1 || layer.alphaLock || layer.shapes?.length) return false
  const pixels = layer.pixels
  if (pixels) {
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return false
  }
  return true
}

function render(source: ImageSource, p: Placement, layer: Layer, w: number, h: number): Layer {
  // Preserve editable reference opacity when tracing on a separate layer.
  // On a shared layer, new brush strokes must stay at their own opacity.
  const empty = (p.trace || p.opacity === 1) && emptyDefault(layer)
  const dest = empty
    ? new Uint8ClampedArray(w * h * 4)
    : (layer.pixels?.slice() ?? new Uint8ClampedArray(w * h * 4))
  const result = { ...layer, pixels: dest, opacity: empty ? p.opacity : layer.opacity }
  const opacity = empty ? 1 : p.opacity
  const rgb: RGB = [0, 0, 0]
  const x0 = Math.max(p.x, 0),
    x1 = Math.min(p.x + p.width, w),
    y0 = Math.max(p.y, 0),
    y1 = Math.min(p.y + p.height, h)
  const data = source.pixels
  if (source.width === p.width && source.height === p.height) {
    for (let y = y0; y < y1; y++) {
      const start = ((y - p.y) * source.width + x0 - p.x) * 4
      let k = 4 * (y * w + x0)
      const end = start + (x1 - x0) * 4
      if (empty) {
        dest.set(data.subarray(start, end), k)
        continue
      }
      for (let src = start; src < end; src += 4, k += 4) {
        rgb[0] = data[src]
        rgb[1] = data[src + 1]
        rgb[2] = data[src + 2]
        paint(dest, k, dest, k, rgb, (data[src + 3] / 255) * opacity, layer.alphaLock)
      }
    }
    return result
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
        rgb[0] = r / a
        rgb[1] = g / a
        rgb[2] = b / a
        paint(dest, k, dest, k, rgb, (a / 255) * opacity, layer.alphaLock)
      }
    }
  }
  return result
}

function validateImage(image: ImageSource) {
  validateDimensions(image.width, image.height)
  if (
    !(image.pixels instanceof Uint8ClampedArray) ||
    image.pixels.length !== image.width * image.height * 4
  )
    throw Error('badImage')
}

// Opening transfers ownership to the new document. No resampling or empty base layer.
export function imageDocument(image: ImageSource): Project {
  validateImage(image)
  const { width, height, pixels, name } = image
  return {
    width,
    height,
    white: false,
    layers: [createLayer('raster', name, width, height, pixels)],
  }
}

// Keep the active layer's identity and sibling order, including inside groups.
export function placeImage(
  doc: Project,
  image: ImageSource,
  p: Placement,
  drawName: string,
  activeId: string,
): Snapshot {
  const { width: w, height: h } = doc
  validateImage(image)
  if (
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
  const target = find(doc.layers, activeId)
  if (!target || target.type === 'group') throw Error('needLayer')
  const existing = list(doc.layers)
  const extra = p.trace ? 1 : 0
  const buffers = existing.filter((l) => l.hasPixels).length + (target.pixels ? 0 : 1) + extra
  if (existing.length + extra > 128 || buffers * w * h * 4 > maxBytes) throw Error('limit')
  const imported = render(image, p, target, w, h)
  const drawing = p.trace ? createLayer('raster', drawName, w, h) : null
  const layers = editList(doc.layers, activeId, (siblings, index) => {
    siblings[index] = imported
    if (drawing) siblings.splice(index + 1, 0, drawing)
  })
  return { doc: { ...doc, layers }, active: drawing?.id ?? activeId }
}
