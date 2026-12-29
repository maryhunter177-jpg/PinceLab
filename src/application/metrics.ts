import type { Sample, Phase } from '../engine/input'

class Ring<T> {
  private readonly entries: T[] = []
  private head = 0
  constructor(private limit: number) {}
  push(item: T) {
    this.entries[this.head] = item
    this.head = (this.head + 1) % this.limit
  }
  values() {
    return this.entries.length < this.limit
      ? this.entries.slice()
      : [...this.entries.slice(this.head), ...this.entries.slice(0, this.head)]
  }
}
export function percentile(data: number[], fraction: number) {
  if (!data.length) return null
  return data.slice().sort((a, b) => a - b)[Math.ceil(data.length * fraction) - 1]
}
export class Metrics {
  private samples = new Ring<Sample & { phase: Phase }>(16000)
  private frames = new Ring<{
    time: number
    workerMs: number
    roundTripMs: number
    samples: number
  }>(4000)
  private pressure = new Ring<number>(144)
  private recent: number[] = []
  private point: Sample | undefined
  private previousType = ''
  private maximum = 0
  private total = 0
  private strokes = 0
  private lastMs: number | null = null
  feed(phase: Phase, points: Sample[]) {
    if (phase === 'cancel') this.strokes = Math.max(0, this.strokes - 1)
    if (phase === 'start') {
      this.strokes++
      this.recent = []
    }
    for (const point of points) {
      if (point.pointerType !== this.previousType) {
        this.recent = []
        this.previousType = point.pointerType
      }
      this.point = point
      this.recent.push(point.time)
      this.samples.push({ ...point, phase })
      this.total++
      if (phase === 'start' || phase === 'move') {
        this.pressure.push(point.pressure)
        this.maximum = Math.max(this.maximum, point.pressure)
      }
    }
    if (phase === 'cancel' || phase === 'end') {
      this.pressure.push(0)
      if (this.point) this.point = { ...this.point, pressure: 0, buttons: 0, eraser: false }
    }
    if (this.recent.length > 2048) this.recent = this.recent.slice(-2048)
  }
  frame(time: number, ms: number, now: number, samples: number) {
    this.lastMs = ms
    this.frames.push({ time, workerMs: ms, roundTripMs: Math.max(0, now - time), samples })
  }
  snapshot(now: number) {
    this.recent = this.recent.filter((time) => time >= now - 1000)
    const span = this.recent.at(-1)! - this.recent[0]
    const hz = span > 0 ? Math.round(((this.recent.length - 1) * 1000) / span) : 0
    return {
      point: this.point,
      graph: this.pressure.values(),
      peak: this.maximum,
      total: this.total,
      strokes: this.strokes,
      lastMs: this.lastMs,
      hz,
    }
  }
  report() {
    const frames = this.frames.values()
    const samples = this.samples.values()
    return {
      schema: 'nanquim.diagnostic',
      version: 1,
      createdAt: new Date().toISOString(),
      total: this.total,
      strokes: this.strokes,
      droppedSamples: this.total - samples.length,
      peakPressure: this.maximum,
      workerP95Ms: percentile(
        frames.map((f) => f.workerMs),
        0.95,
      ),
      roundTripP95Ms: percentile(
        frames.map((f) => f.roundTripMs),
        0.95,
      ),
      samples,
      frames,
    }
  }
}
