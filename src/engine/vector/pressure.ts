import type { PathNode, Point } from '../../core/model'

// Omit unit pressure to keep the compact, constant-width SVG stroke.
export function anchor(p: Point, pressure = 0): PathNode {
  const node: PathNode = { x: p.x, y: p.y }
  if (pressure > 0 && pressure < 1) node.pressure = Math.max(0.05, pressure)
  return node
}

type Reading = { distance: number; pressure: number }

/** Keep pressure changes along a straight drag without copying jitter into the path. */
export class LinePressure {
  private readings: Reading[] = []
  constructor(
    private start: Point,
    private scale: number,
  ) {
    if (start.pressure) this.readings.push({ distance: 0, pressure: start.pressure })
  }

  nodes(end: Point): PathNode[] {
    const dx = end.x - this.start.x
    const dy = end.y - this.start.y
    const distance = Math.hypot(dx, dy)
    const samples = this.readings
    if (!samples.length && !end.pressure) return [anchor(this.start), anchor(end)]
    const pressure = end.pressure || samples.at(-1)?.pressure || 1
    if (!samples.length) samples.push({ distance: 0, pressure })
    // Pulling the end back replaces the part of the profile that was retracted.
    while (samples.length > 1 && samples.at(-1)!.distance >= distance) samples.pop()
    if (distance === 0) return [anchor(this.start, pressure), anchor(end, pressure)]
    // Bound storage even for high-rate tablets. Keep the two ends intact.
    if (samples.length >= 256) {
      // Remove the least informative samples first so narrow peaks survive.
      const pairs = samples.slice(1, -1).map((m, i) => {
        const a = samples[i]
        const b = samples[i + 2]
        const t = (m.distance - a.distance) / (b.distance - a.distance)
        return { m, error: Math.abs(m.pressure - a.pressure - t * (b.pressure - a.pressure)) }
      })
      const keep = pairs
        .sort((a, b) => b.error - a.error)
        .slice(0, 128)
        .map((pair) => pair.m)
      samples.splice(1, samples.length - 2, ...keep.sort((a, b) => a.distance - b.distance))
    }
    samples.push({ distance, pressure })
    const stops = [0, samples.length - 1]
    // Retain the strongest deviations first, ignoring sub-spacing pressure noise.
    const spacing = 6 / this.scale
    while (stops.length < 16) {
      let error = 0.04
      let best = 0
      let insert = 0
      for (let k = 1; k < stops.length; k++) {
        const a = samples[stops[k - 1]]
        const b = samples[stops[k]]
        for (let i = stops[k - 1] + 1; i < stops[k]; i++) {
          const m = samples[i]
          if (m.distance - a.distance < spacing || b.distance - m.distance < spacing) continue
          const t = (m.distance - a.distance) / (b.distance - a.distance)
          const difference = Math.abs(m.pressure - (a.pressure + t * (b.pressure - a.pressure)))
          if (difference > error) {
            error = difference
            best = i
            insert = k
          }
        }
      }
      if (!best) break
      stops.splice(insert, 0, best)
    }
    const start = anchor(this.start, samples[0].pressure)
    if (stops.length > 2) {
      start.pressureStops = stops.slice(1, -1).map((i) => ({
        t: samples[i].distance / distance,
        pressure: Math.max(0.05, samples[i].pressure),
      }))
    }
    return [start, anchor(end, pressure)]
  }
}

export function pressureAt(a: PathNode, d: PathNode, t: number) {
  let from = 0
  let value = a.pressure ?? 1
  for (const stop of a.pressureStops ?? []) {
    if (t === stop.t) return stop.pressure
    if (t < stop.t) return value + ((t - from) / (stop.t - from)) * (stop.pressure - value)
    from = stop.t
    value = stop.pressure
  }
  if (t === 1) return d.pressure ?? 1
  const fraction = (t - from) / (1 - from)
  return (1 - fraction) * value + fraction * (d.pressure ?? 1)
}

/** Remap the retained samples when a segment is split or partly erased. */
export function slicePressure(target: PathNode, a: PathNode, from: number, to: number) {
  const stops = a.pressureStops
    ?.filter(({ t }) => t > from && t < to)
    .map(({ t, pressure }) => ({ t: (t - from) / (to - from), pressure }))
  if (stops?.length) target.pressureStops = stops
  else delete target.pressureStops
}
