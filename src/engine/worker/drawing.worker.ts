import { SAMPLE_STRIDE, type MainMessage, type SurfaceSize, type WorkerMessage } from '../protocol'
import { StrokeJournal } from './journal'
import { InkSurface } from './surface'

const journal = new StrokeJournal()
let surface: InkSurface | undefined
let size: SurfaceSize

function send(message: WorkerMessage): void {
  self.postMessage(message)
}

function report(error: unknown): void {
  send({ v: 1, type: 'error', code: error instanceof Error ? error.message : 'webgl2' })
}

function resetSurface(): void {
  if (!surface) return
  const floatBuffer = surface.resize(size)
  surface.replay(journal.batches())
  send({ v: 1, type: 'ready', floatBuffer })
}

function initialize(canvas: OffscreenCanvas): void {
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    surface = undefined
    send({ v: 1, type: 'error', code: 'contextLost' })
  })
  const restore = () => {
    try {
      surface = new InkSurface(canvas)
      resetSurface()
    } catch (error) {
      surface = undefined
      report(error)
    }
  }
  canvas.addEventListener('webglcontextrestored', restore)
  restore()
}

self.onmessage = ({ data }: MessageEvent<MainMessage>) => {
  try {
    if (data.v !== 1) throw new Error('protocol')
    switch (data.type) {
      case 'init':
        size = data
        initialize(data.canvas)
        break
      case 'resize':
        size = data
        resetSurface()
        break
      case 'clear':
        journal.clear()
        surface?.replay(journal.batches())
        break
      case 'stroke': {
        const start = performance.now()
        const update = journal.apply(data.phase, data.points)
        if (!surface) break
        if (update.replay) surface.replay(journal.batches())
        else if (update.batch) surface.append(update.batch)
        if (update.time !== undefined) {
          send({
            v: 1,
            type: 'frame',
            ms: performance.now() - start,
            time: update.time,
            samples: data.points.byteLength / (SAMPLE_STRIDE * Float64Array.BYTES_PER_ELEMENT),
          })
        }
        break
      }
    }
  } catch (error) {
    report(error)
  }
}
