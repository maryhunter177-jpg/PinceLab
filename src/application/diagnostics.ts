import { createInputSource, packSamples, type Sample } from '../engine/input'
import type { MainMessage, WorkerMessage } from '../engine/protocol'
import { exportLog } from '../platform/tauri'
import { Metrics } from './metrics'
import config from '../../src-tauri/tauri.conf.json'
import { version } from '../../package.json'

export const appName = config.productName
export const appVersion = version
export const appTitle = `${appName} ${appVersion}`
export const emptyMetrics = () => new Metrics().snapshot(0)
export type State = ReturnType<typeof emptyMetrics> & {
  mode: string
  status: 'waiting' | 'ready' | 'error' | 'lost'
  buffer: string
}
export function attach(canvas: HTMLCanvasElement, render: (snapshot: State) => void) {
  let metrics = new Metrics()
  let status: State['status'] = 'waiting'
  let buffer = ''
  let dirty = true
  let timer = 0
  let lastHz = 0
  const worker = new Worker(new URL('../engine/worker/drawing.worker.ts', import.meta.url), {
    type: 'module',
  })
  function send(message: MainMessage, transfer: Transferable[] = []) {
    worker.postMessage(message, transfer)
  }
  let pending: Sample[] = []
  let inFlight = 0
  let resetTime = 0
  function dispatch(phase: 'start' | 'move' | 'end' | 'cancel', points: Sample[]) {
    const data = packSamples(points)
    if (points.length) inFlight++
    send({ v: 1, type: 'stroke', phase, points: data }, [data])
  }
  function flush() {
    if (!pending.length) return
    dispatch('move', pending)
    pending = []
  }
  const input = createInputSource(canvas, (phase, points) => {
    metrics.feed(phase, points)
    dirty = true
    if (phase === 'hover' || status === 'error') return
    // Keep complete samples while bounding the number of outstanding GPU submissions.
    if (phase === 'move' && inFlight >= 2) {
      for (const point of points) pending.push(point)
      return
    }
    if (phase === 'cancel') pending = []
    else flush()
    dispatch(phase, points)
  })
  function refresh() {
    if (!dirty && lastHz === 0) return
    const data = metrics.snapshot(performance.now())
    lastHz = data.hz
    dirty = false
    render({ ...data, mode: input.mode, status, buffer })
  }
  worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
    if (data.v !== 1) return
    switch (data.type) {
      case 'ready':
        if (status === 'lost') {
          inFlight = 0
          flush()
        }
        status = 'ready'
        buffer = data.floatBuffer ? 'RGBA16F' : 'RGBA8'
        break
      case 'error':
        status = data.code === 'contextLost' ? 'lost' : 'error'
        break
      case 'frame':
        if (data.time < resetTime) break
        inFlight = Math.max(0, inFlight - 1)
        if (inFlight < 2) flush()
        metrics.frame(data.time, data.ms, performance.now(), data.samples)
        break
    }
    dirty = true
  }
  worker.onerror = () => {
    status = 'error'
    dirty = true
  }
  function measure() {
    const { width, height } = canvas.getBoundingClientRect()
    return { width, height, dpr: window.devicePixelRatio }
  }
  let current = measure()
  const resize = () => {
    const next = measure()
    if (next.width === current.width && next.height === current.height && next.dpr === current.dpr)
      return
    current = next
    send({ v: 1, type: 'resize', ...current })
  }
  const observer = new ResizeObserver(resize)
  try {
    const surface = canvas.transferControlToOffscreen()
    send({ v: 1, type: 'init', canvas: surface, ...current }, [surface])
    observer.observe(canvas)
    window.addEventListener('resize', resize)
  } catch {
    status = 'error'
  }
  refresh()
  timer = window.setInterval(refresh, 100)
  return {
    clear() {
      pending = []
      inFlight = 0
      resetTime = performance.now()
      send({ v: 1, type: 'clear' })
      metrics = new Metrics()
      dirty = true
      refresh()
    },
    async save() {
      flush()
      const deadline = performance.now() + 3000
      while (inFlight && status === 'ready' && performance.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 10))
      }
      return exportLog(
        JSON.stringify({
          ...metrics.report(),
          mode: input.mode,
          buffer,
          viewport: current,
          pendingBatches: inFlight,
        }),
      )
    },
    dispose() {
      input.dispose()
      observer.disconnect()
      window.removeEventListener('resize', resize)
      window.clearInterval(timer)
      worker.terminate()
    },
  }
}
