import type { Brush, PaintTool, Point } from '../../core/model'
import { paint, parseColor, type RGB } from './color'
import { StrokePath } from './path'

export { floodMask, shapeMask } from './masks'
export { fillPixels } from './color'

const block = 64
const count = block * block
const unit = (value: number) => Math.min(1, Math.max(0, value))

/** Original colors and accumulated coverage only for touched blocks. Holding
 * these until pen-up makes the opacity limit apply to the entire stroke. */
class Scratch {
  readonly original = new Uint8ClampedArray(count * 4)
  readonly coverage = new Float32Array(count)
  readonly pigment?: Uint8ClampedArray

  constructor(mixing: boolean) {
    if (mixing) this.pigment = new Uint8ClampedArray(count * 3)
  }
}

export class Stroke {
  erased = false
  private readonly path: StrokePath
  private readonly blocks = new Map<number, Scratch>()
  private readonly color: RGB
  private readonly ink: RGB
  private readonly columns: number
  private readonly radius: number
  private readonly opacity: number
  private readonly hardness: number
  private readonly mix: number
  private readonly flow: number
  private readonly pigment: RGB = [0, 0, 0]
  private finished = false

  constructor(
    private readonly pixels: Uint8ClampedArray,
    private readonly w: number,
    private readonly h: number,
    private readonly tool: PaintTool,
    private readonly brush: Brush,
    color: string,
    private readonly alphaLock: boolean,
    private readonly mask: Uint8Array | null,
  ) {
    this.columns = Math.ceil(w / block)
    this.color = parseColor(color)
    this.ink = [...this.color]
    this.radius = Math.max(0.5, Math.min(4096, brush.size * 0.5))
    this.opacity = unit(brush.opacity)
    this.hardness = unit(brush.hardness)
    this.mix = tool === 'watercolor' || tool === 'brush' ? unit(brush.mix) : 0
    this.flow = tool === 'airbrush' ? 0.14 : tool === 'watercolor' ? 0.26 : 1
    this.path = new StrokePath(brush.stabilizer, (x, y, p) => this.stamp(x, y, p))
  }

  add(point: Point): void {
    if (this.finished || !this.opacity || (this.alphaLock && this.tool === 'eraser')) return
    // Bound the work for off-paper pointer captures, including very low zoom.
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    const margin = Math.ceil(this.radius) + 128
    this.path.add({
      x: Math.max(-margin, Math.min(this.w + margin, point.x)),
      y: Math.max(-margin, Math.min(this.h + margin, point.y)),
      pressure: point.pressure,
    })
  }

  finish(): void {
    if (this.finished) return
    this.path.finish()
    this.blocks.clear()
    this.finished = true
  }

  /** Pick up visible pigment around the nib before depositing the next dab.
   * The reservoir carries color out of the sampled region and reloads slowly. */
  private pickUp(x: number, y: number, radius: number): void {
    if (!this.mix) return
    let weight = 0
    let red = 0
    let green = 0
    let blue = 0
    const reach = radius * 0.45
    for (let j = -1; j <= 1; j++) {
      const row = Math.floor(y + j * reach)
      if (row < 0 || row >= this.h) continue
      for (let i = -1; i <= 1; i++) {
        const col = Math.floor(x + i * reach)
        if (col < 0 || col >= this.w) continue
        const index = row * this.w + col
        if (this.mask && !this.mask[index]) continue
        const offset = index * 4
        const alpha = this.pixels[offset + 3] / 255
        red += this.pixels[offset] * alpha
        green += this.pixels[offset + 1] * alpha
        blue += this.pixels[offset + 2] * alpha
        weight += alpha
      }
    }
    const pickup = this.mix * (weight / 9) * 0.68
    const reload = 0.025 + 0.26 * (1 - this.mix)
    const sample = [red, green, blue]
    for (let c = 0; c < 3; c++) {
      this.ink[c] += (this.color[c] - this.ink[c]) * reload
      if (weight) this.ink[c] += (sample[c] / weight - this.ink[c]) * pickup
    }
  }

  private stamp(x: number, y: number, pressure: number): number {
    const tool = this.tool
    const p = this.brush.pressureSize ? pressure : 1
    const taper = tool === 'ink' ? p ** 1.4 : p
    const radius = Math.max(0.5, this.radius * (0.05 + 0.95 * taper))
    const opacity = this.opacity * (this.brush.pressureOpacity ? pressure : 1)
    const spacing = Math.max(0.35, radius * (tool === 'marker' ? 0.1 : 0.16))
    if (!opacity) return spacing
    if (tool === 'pencil' && radius < 1) {
      x = Math.floor(x) + 0.5
      y = Math.floor(y) + 0.5
    }
    const left = Math.max(0, Math.floor(x - radius - 0.5))
    const right = Math.min(this.w, Math.ceil(x + radius + 0.5))
    const top = Math.max(0, Math.floor(y - radius - 0.5))
    const bottom = Math.min(this.h, Math.ceil(y + radius + 0.5))
    if (left >= right || top >= bottom) return spacing
    if (this.mix) this.pickUp(x, y, radius)
    const hard = tool === 'ink' || tool === 'marker' ? 1 : this.hardness
    const softness = Math.max(1, radius * (1 - hard) + 0.5)
    const outer = radius + 0.5
    const outer2 = outer * outer
    const airFalloff = 2.5 + (1 - hard) * 4
    const tail = Math.exp(-airFalloff)
    let tile: Scratch | undefined
    let tileId = -1

    for (let row = top; row < bottom; row++) {
      const dy = row + 0.5 - y
      const rowBlock = (row >> 6) * this.columns
      for (let col = left; col < right; col++) {
        const index = row * this.w + col
        if (this.mask && !this.mask[index]) continue
        if (this.alphaLock && !this.pixels[index * 4 + 3]) continue
        const dx = col + 0.5 - x
        let d2 = dx * dx + dy * dy
        if (tool === 'marker') {
          // A diagonal chisel nib, with a narrow axis normal to the broad edge.
          const minor = dx * 0.5 + dy * 0.8660254
          d2 += 5 * minor * minor
        }
        if (d2 >= outer2) continue
        let coverage: number
        if (tool === 'pencil') {
          if (d2 > radius * radius) continue
          // Keep a crisp silhouette while reducing graphite near the rim.
          const edge = Math.min(1, (radius - Math.sqrt(d2)) / (radius * 0.45))
          coverage = hard + (1 - hard) * edge
        } else if (tool === 'airbrush') {
          coverage = (Math.exp((-airFalloff * d2) / outer2) - tail) / (1 - tail)
        } else {
          const distance = Math.sqrt(d2)
          const t = Math.min(1, (outer - distance) / softness)
          coverage = t * t * (3 - 2 * t)
          if (tool === 'watercolor') {
            // A slightly denser wet rim around a translucent wash.
            const ring = (distance / outer - 0.81) * 8
            coverage = 0.68 * coverage + 0.32 * Math.max(0, 1 - ring * ring)
          }
        }
        const id = rowBlock + (col >> 6)
        if (!tile || id !== tileId) {
          tileId = id
          tile = this.blocks.get(id)
          if (!tile) {
            tile = new Scratch(this.mix > 0)
            this.blocks.set(id, tile)
          }
        }
        const slot = (row & 63) * block + (col & 63)
        const limit = this.mask ? (opacity * this.mask[index]) / 255 : opacity
        const prior = tile.coverage[slot]
        const next =
          this.flow === 1 ? limit * coverage : prior + (limit - prior) * coverage * this.flow
        if (next <= prior + 1e-8) continue
        this.deposit(tile, slot, index * 4, prior, next)
      }
    }
    return spacing
  }

  private deposit(tile: Scratch, slot: number, index: number, prior: number, amount: number): void {
    const original = tile.original
    const offset = slot * 4
    const pixels = this.pixels
    if (prior === 0) {
      original[offset] = pixels[index]
      original[offset + 1] = pixels[index + 1]
      original[offset + 2] = pixels[index + 2]
      original[offset + 3] = pixels[index + 3]
    }
    tile.coverage[slot] = amount
    if (this.tool === 'eraser') {
      pixels[index + 3] = original[offset + 3] * (1 - amount)
      if (original[offset + 3] !== pixels[index + 3]) this.erased = true
      if (original[offset + 3] && !pixels[index + 3])
        pixels[index] = pixels[index + 1] = pixels[index + 2] = 0
      return
    }
    let color = this.ink
    if (tile.pigment) {
      const pos = slot * 3
      const kept = prior / amount
      for (let c = 0; c < 3; c++) {
        this.pigment[c] = tile.pigment[pos + c] * kept + color[c] * (1 - kept)
        tile.pigment[pos + c] = this.pigment[c]
      }
      color = this.pigment
    }
    paint(pixels, index, original, offset, color, amount, this.alphaLock)
  }
}
