import { SAMPLE_STRIDE, type StrokePhase } from '../protocol'

// Two (x, y, radius) triples per instanced capsule. Geometry stays in CSS pixels,
// so moving to another display never rescales previously rounded pixels.
export const SEGMENT_STRIDE = 6

export interface Batch {
  segments: Float32Array
  eraser: boolean
}

interface Update {
  replay: boolean
  batch?: Batch
  time?: number
}

export function tipRadius(pressure: number, eraser: boolean): number {
  return (0.65 + 4.35 * Math.min(1, Math.max(0, pressure))) * (eraser ? 2.5 : 1)
}

class Stroke {
  private data = new Float32Array(SEGMENT_STRIDE * 8)
  private used = 0
  private eraser = false

  append(samples: Float64Array): Batch {
    const start = this.used
    if (start === 0) this.eraser = samples[7] === 1
    const capacity = start + (samples.length / SAMPLE_STRIDE) * SEGMENT_STRIDE
    if (capacity > this.data.length) {
      const storage = new Float32Array(Math.max(capacity, this.data.length * 2))
      storage.set(this.data)
      this.data = storage
    }
    for (let i = 0; i < samples.length; i += SAMPLE_STRIDE) {
      const x = Math.fround(samples[i]!)
      const y = Math.fround(samples[i + 1]!)
      const radius = Math.fround(tipRadius(samples[i + 2]!, this.eraser))
      const offset = this.used
      const data = this.data
      if (offset === 0) {
        // A tap without movement must still draw a full circle.
        data[offset] = x
        data[offset + 1] = y
        data[offset + 2] = radius
      } else {
        if (data[offset - 3] === x && data[offset - 2] === y && data[offset - 1] === radius)
          continue
        data.copyWithin(offset, offset - 3, offset)
      }
      data[offset + 3] = x
      data[offset + 4] = y
      data[offset + 5] = radius
      this.used += SEGMENT_STRIDE
    }
    return this.view(start)
  }

  view(start = 0): Batch {
    return { segments: this.data.subarray(start, this.used), eraser: this.eraser }
  }
}

/** CPU source of truth for the disposable test pad, including during GL loss. */
export class StrokeJournal {
  private committed: Batch[] = []
  private active: Stroke | undefined;

  *batches(): Iterable<Batch> {
    yield* this.committed
    if (this.active) yield this.active.view()
  }

  clear(): void {
    this.committed = []
    this.active = undefined
  }

  apply(phase: StrokePhase, points: ArrayBuffer): Update {
    if (phase === 'cancel') {
      const replay = !!this.active
      this.active = undefined
      return { replay }
    }
    if (points.byteLength % (SAMPLE_STRIDE * Float64Array.BYTES_PER_ELEMENT) !== 0)
      throw new Error('invalidSamples')
    const samples = new Float64Array(points)
    if (!samples.every(Number.isFinite)) throw new Error('invalidSamples')
    const update: Update = { replay: false }
    if (phase === 'start') {
      update.replay = !!this.active
      this.active = new Stroke()
    }
    if (!this.active) return update
    if (samples.length > 0) {
      update.batch = this.active.append(samples)
      update.time = samples[samples.length - 2]!
    }
    if (phase === 'end') {
      const complete = this.active.view()
      if (complete.segments.length) this.committed.push(complete)
      this.active = undefined
    }
    return update
  }
}
