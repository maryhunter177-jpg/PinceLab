export type RGB = [number, number, number]

export function parseColor(color: string): RGB {
  const rgb = Number.parseInt(color.slice(1), 16)
  return [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255]
}

/** Source-over in straight RGBA8. With transparency locked use source-atop. */
export function paint(
  pixels: Uint8ClampedArray,
  index: number,
  base: Uint8ClampedArray,
  offset: number,
  color: RGB,
  amount: number,
  alphaLock: boolean,
): void {
  const oldAlpha = base[offset + 3]
  if ((alphaLock && !oldAlpha) || amount <= 0) return
  const alpha = alphaLock ? oldAlpha : amount * 255 + oldAlpha * (1 - amount)
  pixels[index + 3] = alpha
  if (!pixels[index + 3]) return
  const weight = alphaLock ? amount : (amount * 255) / alpha
  const inverse = 1 - weight
  pixels[index] = base[offset] * inverse + color[0] * weight
  pixels[index + 1] = base[offset + 1] * inverse + color[1] * weight
  pixels[index + 2] = base[offset + 2] * inverse + color[2] * weight
}

export function fillPixels(
  pixels: Uint8ClampedArray,
  mask: Uint8Array,
  color: string,
  opacity: number,
  alphaLock: boolean,
): void {
  if (!(opacity > 0)) return
  const rgb = parseColor(color)
  const scale = Math.min(1, opacity) / 255
  const length = Math.min(mask.length, pixels.length / 4)
  for (let i = 0; i < length; i++) {
    if (mask[i]) paint(pixels, i * 4, pixels, i * 4, rgb, mask[i] * scale, alphaLock)
  }
}
