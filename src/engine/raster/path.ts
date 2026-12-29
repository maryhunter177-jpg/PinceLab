import type { Point } from '../../core/model'

type Contact = Required<Point>
type Stamp = (x: number, y: number, pressure: number) => number

/** A distance-domain low-pass filter. Integrating the linear ramp between
 * contacts avoids extra lag when the tablet reports more samples. */
function stabilize(last: Contact, raw: Contact, next: Contact, length: number): Contact {
  if (!length) return next
  const d = Math.hypot(next.x - raw.x, next.y - raw.y) / length
  if (d < 1e-6) return { ...last, pressure: next.pressure }
  const decay = Math.exp(-d)
  const lag = (1 - decay) / d
  const filter = (a: number, b: number, c: number) => c + (a - b) * decay - (c - b) * lag
  return {
    x: filter(last.x, raw.x, next.x),
    y: filter(last.y, raw.y, next.y),
    pressure: filter(last.pressure, raw.pressure, next.pressure),
  }
}

export class StrokePath {
  private raw?: Contact
  private previous?: Contact
  private last?: Contact
  private remainder = 0
  private lastStamp?: Contact
  private readonly length: number

  constructor(
    stabilizer: number,
    private readonly stamp: Stamp,
  ) {
    this.length = Math.min(10, Math.max(0, stabilizer)) ** 2 * 0.24
  }

  add(point: Point): void {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    const contact: Contact = {
      x: point.x,
      y: point.y,
      pressure: Number.isFinite(point.pressure) ? Math.max(0, Math.min(1, point.pressure!)) : 1,
    }
    if (!this.last || !this.raw) {
      this.last = contact
      this.place(contact)
    } else {
      const filtered = stabilize(this.last, this.raw, contact, this.length)
      this.curve(this.last, filtered)
      this.last = filtered
    }
    this.raw = contact
  }

  finish(): void {
    if (!this.raw || !this.last) return
    if (this.raw !== this.last) this.curve(this.last, this.raw)
    const tip = this.lastStamp
    if (!tip || Math.hypot(this.raw.x - tip.x, this.raw.y - tip.y) > 0.01) this.place(this.raw)
    this.last = this.raw = this.previous = this.lastStamp = undefined
  }

  private place(point: Contact): void {
    this.remainder = this.stamp(point.x, point.y, point.pressure)
    this.lastStamp = point
  }

  private curve(a: Contact, b: Contact): void {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const distance = Math.hypot(dx, dy)
    if (distance < 1e-5) {
      if (Math.abs(b.pressure - a.pressure) > 0.01) this.place(b)
      return
    }
    // Centripetal Catmull-Rom with an extrapolated fourth knot. This avoids
    // waiting for another pen event to show the most recent segment.
    const before = this.previous
    this.previous = a
    if (!before || distance < 1) {
      this.line(a, b)
      return
    }
    const ax = a.x - before.x
    const ay = a.y - before.y
    const previousLength = Math.hypot(ax, ay)
    if (previousLength < 1e-5 || ax * dx + ay * dy < -0.3 * previousLength * distance) {
      this.line(a, b)
      return
    }
    const ratio = Math.sqrt(distance / previousLength)
    const bendX = (ax * ratio * ratio - dx * ratio) / (1 + ratio)
    const bendY = (ay * ratio * ratio - dy * ratio) / (1 + ratio)
    const steps = Math.min(48, Math.ceil(Math.sqrt(Math.hypot(bendX, bendY) * 3)))
    let start = a
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      const weight = t * (1 - t) ** 2
      const end = {
        x: a.x + dx * t + bendX * weight,
        y: a.y + dy * t + bendY * weight,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
      }
      this.line(start, end)
      start = end
    }
    this.line(start, b)
  }

  private line(a: Contact, b: Contact): void {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const distance = Math.hypot(dx, dy)
    if (distance < 1e-8) return
    let along = this.remainder
    while (along <= distance) {
      const t = along / distance
      this.place({
        x: a.x + dx * t,
        y: a.y + dy * t,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
      })
      along += this.remainder
    }
    this.remainder = along - distance
  }
}
