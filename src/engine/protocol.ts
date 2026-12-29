export interface SurfaceSize {
  /** Width and height in CSS pixels. */
  width: number
  height: number
  dpr: number
}

export type StrokePhase = 'start' | 'move' | 'end' | 'cancel'

/** Transfer ownership of the buffer. Each sample is eight Float64 values:
 * x, y, pressure, tiltX, tiltY, twist, DOMHighResTimeStamp, eraser (0 or 1).
 */
export const SAMPLE_STRIDE = 8

export type MainMessage =
  | ({ v: 1; type: 'init'; canvas: OffscreenCanvas } & SurfaceSize)
  | ({ v: 1; type: 'resize' } & SurfaceSize)
  | { v: 1; type: 'stroke'; phase: StrokePhase; points: ArrayBuffer }
  | { v: 1; type: 'clear' }

export type WorkerMessage =
  | { v: 1; type: 'ready'; floatBuffer: boolean }
  /** Worker CPU time through GL submission, and timestamp of the last input sample. */
  | { v: 1; type: 'frame'; ms: number; time: number; samples: number }
  | { v: 1; type: 'error'; code: string }
