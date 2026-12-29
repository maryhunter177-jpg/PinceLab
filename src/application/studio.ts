import { createInputSource, packSamples, type Sample } from '../engine/input'
import type { Request, Reply, Command } from '../core/actions'
import type { Settings, Point } from '../core/model'
export { paintTools, vectorTools } from '../core/model'
export type {
  Settings,
  Point,
  LayerInfo,
  Brush,
  PaintTool,
  Shape,
  Tool,
  Blend,
} from '../core/model'
export type { Sample } from '../engine/input'
export type { StudioState, Command, Reply, ImageSource, Placement } from '../core/actions'
export { openProject, saveFile } from '../platform/files'
export { protect, closeWindow } from '../platform/close'
export { shapePath } from '../engine/vector'
export type View = { scale: number; x: number; y: number; angle: number; mirror: boolean }
export const initialView: View = { scale: 1, x: 0, y: 0, angle: 0, mirror: false }
export function localPoint(x: number, y: number, v: View): Point {
  const angle = (v.angle * Math.PI) / 180,
    dx = x - v.x,
    dy = y - v.y
  return {
    x: ((dx * Math.cos(angle) + dy * Math.sin(angle)) / v.scale) * (v.mirror ? -1 : 1),
    y: (dy * Math.cos(angle) - dx * Math.sin(angle)) / v.scale,
  }
}
export function zoom(v: View, factor: number, x = 0, y = 0) {
  const scale = Math.min(32, Math.max(0.01, v.scale * factor))
  return { ...v, scale, x: x - ((x - v.x) * scale) / v.scale, y: y - ((y - v.y) * scale) / v.scale }
}
export interface Live {
  settings: Settings
  eraser?: Settings['brush']
  view: View
  width: number
  height: number
  blocked: boolean
  pan: boolean
  alt: boolean
  shift: boolean
}
export function session(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
  live: Live,
  receive: (reply: Reply) => void,
  setView: (v: View) => void,
  telemetry: (sample: Sample) => void,
  name: string,
) {
  const worker = new Worker(new URL('../engine/worker/studio.worker.ts', import.meta.url), {
    type: 'module',
  })
  function post(message: Request, transfer: Transferable[] = []) {
    worker.postMessage(message, transfer)
  }
  worker.onmessage = (e: MessageEvent<Reply>) => {
    if (e.data.v === 1) receive(e.data)
  }
  worker.onerror = () => receive({ type: 'error', v: 1, code: 'gpu' })
  const surface = canvas.transferControlToOffscreen()
  post({ type: 'init', v: 1, canvas: surface, name }, [surface])
  let gesture: Settings | undefined
  let drag: { x: number; y: number; view: View } | undefined
  let last: Sample | undefined
  let variablePressure = false
  function execute(command: Command, transfer: Transferable[] = []) {
    post({ type: 'command', v: 1, command }, transfer)
  }
  function send(phase: 'start' | 'move' | 'end' | 'cancel', samples: Sample[]) {
    if (!gesture) return
    const points = packSamples(samples)
    execute({ op: 'gesture', settings: gesture, points, phase }, [points])
  }
  function cancel() {
    if (gesture) send('cancel', [])
    gesture = undefined
    drag = undefined
  }
  const input = createInputSource(stage, (phase, points) => {
    const end = points.at(-1)
    if (phase === 'cancel') {
      cancel()
      return
    }
    if (live.blocked) {
      cancel()
      return
    }
    if (phase === 'start' && end) {
      if (live.pan) drag = { x: end.x, y: end.y, view: live.view }
      else {
        const options = live.settings
        variablePressure = false
        gesture = {
          ...options,
          brush: end.eraser && live.eraser ? live.eraser : options.brush,
          straight: live.shift,
          tool: live.alt ? 'picker' : end.eraser ? 'eraser' : options.tool,
        }
      }
    }
    if (drag) {
      if (end)
        setView({ ...drag.view, x: drag.view.x + end.x - drag.x, y: drag.view.y + end.y - drag.y })
      if (phase === 'end') drag = undefined
      return
    }
    const cx = stage.clientWidth / 2,
      cy = stage.clientHeight / 2
    const projected = points.map((p) => {
      const loc = localPoint(p.x - cx, p.y - cy, live.view)
      if (p.pointerType === 'pen' && p.pressure > 0 && p.pressure !== 0.5) variablePressure = true
      const pressure =
        p.pointerType === 'mouse' ||
        (p.pointerType === 'pen' &&
          (p.pressure <= 0 || (!variablePressure && p.pressure === 0.5)) &&
          phase !== 'end')
          ? 1
          : p.pressure
      return { ...p, pressure, x: loc.x + live.width / 2, y: loc.y + live.height / 2 }
    })
    if (projected.length) last = projected.at(-1)
    if (
      phase === 'start' &&
      last &&
      (last.x < 0 || last.y < 0 || last.x >= live.width || last.y >= live.height) &&
      gesture?.tool !== 'nodes'
    )
      gesture = undefined
    if (phase !== 'hover' && gesture) send(phase, projected)
    if (phase === 'end') gesture = undefined
  })
  const clock = window.setInterval(() => {
    if (last) {
      telemetry(last)
      last = undefined
    }
  }, 55)
  function wheel(e: WheelEvent) {
    e.preventDefault()
    if (live.blocked || gesture || drag) return
    const box = stage.getBoundingClientRect()
    setView(
      zoom(
        live.view,
        Math.exp(-Math.max(-400, Math.min(400, e.deltaY)) * 0.0018),
        e.clientX - box.left - box.width / 2,
        e.clientY - box.top - box.height / 2,
      ),
    )
  }
  stage.addEventListener('wheel', wheel, { passive: false })
  return {
    cancel,
    execute(command: Command) {
      if (command.op !== 'saved' && gesture) {
        if (command.op === 'undo' || command.op === 'cancel') {
          cancel()
          return
        }
        send('end', [])
        gesture = undefined
      }
      execute(command, command.op === 'place' ? [command.image.pixels.buffer as ArrayBuffer] : [])
    },
    destroy() {
      window.clearInterval(clock)
      stage.removeEventListener('wheel', wheel)
      input.dispose()
      worker.terminate()
    },
  }
}
