import { createInputSource, packSamples, type Sample } from '../engine/input'
import { onNearSwitch } from '../platform/pen'
import type { Request, Reply, Command } from '../core/actions'
import type { Settings, Point } from '../core/model'
import { vectorTools } from '../core/model'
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
export { openDocument, saveFile } from '../platform/files'
export { protect, closeWindow, setWindowTitle } from '../platform/close'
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
// Rotate the viewport about a screen point, keeping the paper under the nib.
export function rotateView(v: View, delta: number, x = v.x, y = v.y): View {
  const radians = (delta * Math.PI) / 180
  const cos = Math.cos(radians),
    sin = Math.sin(radians)
  const dx = v.x - x,
    dy = v.y - y
  return {
    ...v,
    angle: ((v.angle + delta + 540) % 360) - 180,
    x: x + cos * dx - sin * dy,
    y: y + sin * dx + cos * dy,
  }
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
  invertPen: boolean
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
    const reply = e.data
    if (reply.v !== 1) return
    if (reply.type === 'navigate') {
      // A secondary press missed the vector paths. Keep its original screen pivot.
      if (!gesture || gesture.secondaryAt)
        navigate(live.invertPen ? 1 : -1, reply.ctrl, reply.at, true)
    } else receive(reply)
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
  let hover: { x: number; y: number } | undefined
  let nearHeld = false
  let nativeTime = -Infinity
  let fallbackTime = -Infinity
  let nearTimeout = 0
  function releaseNear() {
    nearHeld = false
    window.clearTimeout(nearTimeout)
  }
  function resetSwitch() {
    releaseNear()
    nativeTime = fallbackTime = -Infinity
    forgetPosition()
  }
  function forgetPosition() {
    hover = undefined
  }
  function navigate(direction: number, ctrl: boolean, at = hover, missedPath = false) {
    if (live.blocked || (gesture && !missedPath) || drag) return
    const x = at ? at.x - stage.clientWidth / 2 : 0
    const y = at ? at.y - stage.clientHeight / 2 : 0
    setView(
      ctrl
        ? rotateView(live.view, -direction * 15, x, y)
        : zoom(live.view, direction > 0 ? 1.25 : 0.8, x, y),
    )
  }
  // Only compare different sources. Distinct presses from the same device
  // must work immediately, including two fast taps of the same button.
  function shortcut(direction: number, ctrl: boolean, at = hover) {
    if (direction > 0) {
      const now = performance.now()
      if (nearHeld || now - nativeTime < 85) return
      fallbackTime = now
    }
    navigate(direction, ctrl, at)
  }
  const stopNear = onNearSwitch((down, ctrl, nx, ny) => {
    if (!down) {
      releaseNear()
      return
    }
    if (live.blocked || nearHeld || !document.hasFocus()) return
    const clientX = nx * window.innerWidth
    const clientY = ny * window.innerHeight
    if (!stage.contains(document.elementFromPoint(clientX, clientY))) return
    nearHeld = true
    // Release even if the device is disconnected with its switch held.
    nearTimeout = window.setTimeout(releaseNear, 5000)
    const now = performance.now()
    if (now - fallbackTime < 85) {
      fallbackTime = -Infinity
      return
    }
    nativeTime = now
    const box = stage.getBoundingClientRect()
    navigate(1, ctrl, { x: clientX - box.left, y: clientY - box.top })
  })
  const input = createInputSource(
    stage,
    (phase, points) => {
      const end = points.at(-1)
      if (end) hover = end
      if (phase === 'cancel') {
        cancel()
        return
      }
      if (live.blocked) {
        cancel()
        return
      }
      if (phase === 'start' && nearHeld) return
      if (phase === 'start' && end) {
        if (live.pan) drag = { x: end.x, y: end.y, view: live.view }
        else {
          const options = live.settings
          variablePressure = false
          gesture = {
            ...options,
            vectorPressure:
              options.vectorPressure &&
              end.pointerType === 'pen' &&
              !live.alt &&
              !end.eraser &&
              (options.tool === 'line' || options.tool === 'bezier'),
            brush: end.eraser && live.eraser ? live.eraser : options.brush,
            straight: live.shift,
            ctrl: end.ctrlKey,
            secondaryAt: end.buttons & 2 ? { x: end.x, y: end.y } : undefined,
            tool: live.alt ? 'picker' : end.eraser ? 'eraser' : options.tool,
          }
        }
      }
      if (drag) {
        if (end)
          setView({
            ...drag.view,
            x: drag.view.x + end.x - drag.x,
            y: drag.view.y + end.y - drag.y,
          })
        if (phase === 'end') drag = undefined
        return
      }
      const cx = stage.clientWidth / 2,
        cy = stage.clientHeight / 2
      const projected = points.map((p) => {
        const loc = localPoint(p.x - cx, p.y - cy, live.view)
        if (p.pointerType === 'pen' && p.pressure > 0 && p.pressure !== 0.5) variablePressure = true
        const missing =
          p.pointerType === 'pen' && (p.pressure <= 0 || (!variablePressure && p.pressure === 0.5))
        // An unknown first reading must not become a full-width spike in a vector.
        const pressure =
          p.pointerType === 'mouse'
            ? 1
            : missing
              ? gesture?.vectorPressure || phase === 'end'
                ? 0
                : 1
              : p.pressure
        return { ...p, pressure, x: loc.x + live.width / 2, y: loc.y + live.height / 2 }
      })
      if (projected.length) {
        last = projected.at(-1)
        if (last && gesture?.vectorPressure && !last.pressure && phase !== 'end')
          last = { ...last, pressure: 1 }
      }
      if (
        phase === 'start' &&
        last &&
        (last.x < 0 || last.y < 0 || last.x >= live.width || last.y >= live.height) &&
        gesture?.tool !== 'nodes' &&
        !gesture?.secondaryAt
      )
        gesture = undefined
      if (phase !== 'hover' && gesture) send(phase, projected)
      if (phase === 'end') gesture = undefined
    },
    (direction, ctrl, x, y) => {
      shortcut(live.invertPen ? -direction : direction, ctrl, { x, y })
    },
    () =>
      !live.blocked &&
      !live.pan &&
      !live.alt &&
      !nearHeld &&
      vectorTools.some((tool) => live.settings.tool === tool),
  )
  const clock = window.setInterval(() => {
    if (last) {
      telemetry(last)
      last = undefined
    }
  }, 55)
  let lastTurn = -Infinity
  let lastDirection = 0
  function wheel(e: WheelEvent) {
    e.preventDefault()
    if (live.blocked || gesture || drag || nearHeld || !e.deltaY) return
    const box = stage.getBoundingClientRect()
    if (e.ctrlKey) {
      const direction = -Math.sign(e.deltaY)
      // A high-resolution wheel can send dozens of small deltas per notch.
      if (
        e.deltaMode === 0 &&
        Math.abs(e.deltaY) < 40 &&
        lastDirection === direction &&
        e.timeStamp - lastTurn < 100
      )
        return
      lastTurn = e.timeStamp
      lastDirection = direction
      navigate(direction, true, { x: e.clientX - box.left, y: e.clientY - box.top })
      return
    }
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
  stage.addEventListener('pointerleave', forgetPosition)
  window.addEventListener('blur', resetSwitch)
  return {
    cancel,
    navigate: shortcut,
    execute(command: Command) {
      if (command.op !== 'saved' && gesture) {
        if (command.op === 'undo' || command.op === 'cancel') {
          cancel()
          return
        }
        send('end', [])
        gesture = undefined
      }
      execute(
        command,
        command.op === 'openPsd'
          ? [command.bytes.buffer as ArrayBuffer]
          : command.op === 'place' || command.op === 'openImage'
            ? [command.image.pixels.buffer as ArrayBuffer]
            : [],
      )
    },
    destroy() {
      window.clearInterval(clock)
      stage.removeEventListener('wheel', wheel)
      stage.removeEventListener('pointerleave', forgetPosition)
      window.removeEventListener('blur', resetSwitch)
      stopNear()
      releaseNear()
      input.dispose()
      worker.terminate()
    },
  }
}
