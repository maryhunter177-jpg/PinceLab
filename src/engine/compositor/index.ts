import type { Blend, Layer, Project, Shape } from '../../core/model'
import { renderVectors } from '../vector'

interface Surface {
  pixels: Uint8ClampedArray
  opacity: number
}

interface Snapshot {
  pixels: Uint8ClampedArray
  width: number
  height: number
}

// Immutable shape arrays preserve identity between strokes on other layers.
// Bound both retained pixels and the number of historical snapshots.
const vectors = new Map<Shape[], Snapshot>()
const budget = 48 * 1024 * 1024
let bytes = 0

function rasterize(shapes: Shape[], width: number, height: number) {
  const entry = vectors.get(shapes)
  if (entry) {
    vectors.delete(shapes)
    if (entry.width === width && entry.height === height) {
      vectors.set(shapes, entry)
      return entry.pixels
    }
    bytes -= entry.pixels.byteLength
  }
  const pixels = renderVectors(shapes, width, height)
  if (pixels.byteLength <= budget) {
    while (bytes + pixels.byteLength > budget || vectors.size >= 8) {
      const oldest = vectors.entries().next().value
      if (!oldest) break
      bytes -= oldest[1].pixels.byteLength
      vectors.delete(oldest[0])
    }
    vectors.set(shapes, { pixels, width, height })
    bytes += pixels.byteLength
  }
  return pixels
}

// W3C Compositing and Blending level 1, separable modes in sRGB byte space.
function blend(mode: Blend, b: number, s: number): number {
  switch (mode) {
    case 'normal':
      return s
    case 'multiply':
      return (b * s) / 255
    case 'screen':
      return b + s - (b * s) / 255
    case 'overlay':
      return b < 127.5 ? (2 * b * s) / 255 : 255 - (2 * (255 - b) * (255 - s)) / 255
    case 'lighten':
      return Math.max(b, s)
    case 'darken':
      return Math.min(b, s)
  }
}

function over(
  dst: Uint8ClampedArray,
  src: Uint8ClampedArray,
  opacity: number,
  mode: Blend,
  mask?: Surface,
) {
  const factor = opacity / 255
  const maskFactor = (mask?.opacity ?? 1) / 255
  for (let i = 0; i < dst.length; i += 4) {
    if (!src[i + 3]) continue
    const a = src[i + 3] * factor * (mask ? mask.pixels[i + 3] * maskFactor : 1)
    if (!a) continue
    const b = dst[i + 3] / 255
    if (!b || (a === 1 && mode === 'normal')) {
      dst[i] = src[i]
      dst[i + 1] = src[i + 1]
      dst[i + 2] = src[i + 2]
      dst[i + 3] = a * 255
      continue
    }
    const back = b * (1 - a)
    const alpha = a + back
    if (mode === 'normal') {
      const weight = a / alpha
      dst[i] += (src[i] - dst[i]) * weight
      dst[i + 1] += (src[i + 1] - dst[i + 1]) * weight
      dst[i + 2] += (src[i + 2] - dst[i + 2]) * weight
    } else {
      // Straight RGBA: only the intersection of both coverages is blended.
      const front = a * (1 - b)
      const overlap = a * b
      for (let j = i; j < i + 3; j++) {
        dst[j] = (back * dst[j] + front * src[j] + overlap * blend(mode, dst[j], src[j])) / alpha
      }
    }
    dst[i + 3] = alpha * 255
  }
}

function stack(layers: Layer[], w: number, h: number): Uint8ClampedArray | undefined {
  let result: Uint8ClampedArray | undefined
  let base: Surface | undefined
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i]
    if (!layer.clip) base = undefined
    if (!layer.visible || layer.opacity <= 0 || (layer.clip && !base)) continue
    let pixels: Uint8ClampedArray | undefined
    if (layer.type === 'group') pixels = stack(layer.children ?? [], w, h)
    else {
      pixels = layer.pixels
      if (layer.shapes?.length) {
        const paths = rasterize(layer.shapes, w, h)
        if (pixels) {
          // Isolate both parts before applying opacity, clipping or blend mode.
          pixels = pixels.slice()
          over(pixels, paths, 1, 'normal')
        } else pixels = paths
      }
    }
    if (!pixels) continue
    const opacity = Math.min(1, layer.opacity)
    if (!result && opacity === 1) {
      // Groups and mixed layers already have a private buffer. Don't mutate
      // source pixels, the vector cache or the base of a clipping group.
      const isolated = layer.type === 'group' || (layer.pixels && layer.shapes?.length)
      result = isolated && !layers[i + 1]?.clip ? pixels : pixels.slice()
    } else {
      result ??= new Uint8ClampedArray(w * h * 4)
      over(result, pixels, opacity, layer.blend, layer.clip ? base : undefined)
    }
    if (!layer.clip && layers[i + 1]?.clip) base = { pixels, opacity }
  }
  return result
}

/** Fresh, transferable straight RGBA8. The paper is behind the isolated artwork. */
export function compose(project: Project, white = project.white): Uint8ClampedArray {
  const { layers, width, height } = project
  const pixels = stack(layers, width, height) ?? new Uint8ClampedArray(width * height * 4)
  if (white) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 255) continue
      const alpha = pixels[i + 3] / 255
      pixels[i] = 255 - (255 - pixels[i]) * alpha
      pixels[i + 1] = 255 - (255 - pixels[i + 1]) * alpha
      pixels[i + 2] = 255 - (255 - pixels[i + 2]) * alpha
      pixels[i + 3] = 255
    }
  }
  return pixels
}
