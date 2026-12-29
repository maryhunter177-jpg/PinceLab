export interface Sample {
  x: number
  y: number
  pressure: number
  tiltX: number
  tiltY: number
  twist: number
  time: number
  pointerType: string
  buttons: number
  ctrlKey?: boolean
  eraser: boolean
}

export type Phase = 'start' | 'move' | 'end' | 'cancel' | 'hover'

export interface InputSource {
  readonly mode: 'pointerrawupdate' | 'pointermove'
  dispose(): void
}

// The worker uses CSS pixels and DOMHighResTimeStamp, independent of display DPR.
export function packSamples(samples: Sample[]): ArrayBuffer {
  const data = new Float64Array(samples.length * 8)
  let offset = 0
  for (const point of samples) {
    data[offset++] = point.x
    data[offset++] = point.y
    data[offset++] = point.pressure
    data[offset++] = point.tiltX
    data[offset++] = point.tiltY
    data[offset++] = point.twist
    data[offset++] = point.time
    data[offset++] = Number(point.eraser)
  }
  return data.buffer
}

const tip = 1
const secondary = 2
const eraser = 32
const forward = 4 | 16 // middle or forward
const backward = secondary | 8 // secondary or back
const buttonMask = [tip, 4, secondary, 8, 16, eraser]

function hasEraser(event: PointerEvent): boolean {
  return event.pointerType === 'pen' && (event.button === 5 || (event.buttons & eraser) !== 0)
}

function sample(event: PointerEvent, bounds: DOMRect, isEraser: boolean): Sample {
  return {
    x: event.clientX - bounds.left,
    y: event.clientY - bounds.top,
    pressure: event.pointerType === 'mouse' ? 1 : Math.min(1, Math.max(0, event.pressure)),
    tiltX: event.tiltX ?? 0,
    tiltY: event.tiltY ?? 0,
    twist: event.twist ?? 0,
    time: event.timeStamp,
    pointerType: event.pointerType,
    buttons: event.buttons,
    ctrlKey: !!event.ctrlKey,
    eraser: isEraser,
  }
}

interface Contact {
  id: number
  type: string
  drawing: boolean
  erasing: boolean
  // Defined while navigation owns this gesture, including a tip-only tail.
  navigation?: number
  secondaryDrag?: boolean
}

/** A cancellation without a physical sample emits an empty batch. */
export function createInputSource(
  element: HTMLElement,
  emit: (phase: Phase, samples: Sample[]) => void,
  navigate?: (direction: 1 | -1, ctrl: boolean, x: number, y: number) => void,
  claimSecondary?: (x: number, y: number, ctrl: boolean) => boolean,
): InputSource {
  const doc = element.ownerDocument
  const view = doc.defaultView
  const mode =
    'onpointerrawupdate' in element || (view && 'onpointerrawupdate' in view)
      ? 'pointerrawupdate'
      : 'pointermove'
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let contact: Contact | undefined
  let nearbyPen: number | undefined

  function release() {
    const previous = contact
    contact = undefined
    if (previous && element.hasPointerCapture(previous.id)) {
      element.releasePointerCapture(previous.id)
    }
  }

  function cancel() {
    const drawing = contact?.drawing
    release()
    if (drawing) emit('cancel', [])
  }

  function reset() {
    nearbyPen = undefined
    cancel()
  }

  function approach(event: PointerEvent) {
    if (event.pointerType !== 'pen') return
    nearbyPen = event.pointerId
    if (contact?.type === 'touch') cancel()
  }

  function accepts(event: PointerEvent) {
    approach(event)
    if (event.pointerType === 'touch' && nearbyPen !== undefined) return false
    return !contact || contact.id === event.pointerId
  }

  function capture(event: PointerEvent) {
    try {
      element.setPointerCapture(event.pointerId)
    } catch (error) {
      // A synthetic event or a device that just disconnected may have no active ID.
      if (!(error instanceof DOMException) || error.name !== 'NotFoundError') {
        contact = undefined
        throw error
      }
    }
  }

  function startSecondary(point: PointerEvent, bounds: DOMRect, ctrl: boolean, hover?: Sample[]) {
    if (
      contact ||
      !claimSecondary ||
      (point.pointerType !== 'mouse' && point.pointerType !== 'pen') ||
      hasEraser(point) ||
      (!(point.buttons & secondary) && !(point.type === 'pointerdown' && point.button === 2))
    )
      return false
    const first = sample(point, bounds, false)
    if (!claimSecondary(first.x, first.y, ctrl)) return false
    if (hover?.length) emit('hover', hover)
    contact = {
      id: point.pointerId,
      type: point.pointerType,
      drawing: true,
      erasing: false,
      secondaryDrag: true,
    }
    capture(point)
    first.buttons |= secondary
    first.ctrlKey = ctrl
    emit('start', [first])
    return true
  }

  function finishSecondary(point: PointerEvent, bounds: DOMRect) {
    if (!contact?.secondaryDrag || point.buttons & secondary) return
    const drawing = contact.drawing
    // A tip already touching the surface must lift before it can start a stroke.
    contact.drawing = false
    if (!point.buttons) release()
    if (drawing)
      emit(
        'end',
        point.type === 'pointerup' || point.button === 2 ? [sample(point, bounds, false)] : [],
      )
  }

  function navigation(point: PointerEvent, bounds: DOMRect, down: boolean, ctrl: boolean): boolean {
    if (!navigate || (point.pointerType !== 'pen' && point.pointerType !== 'mouse')) return false
    // On a move, button denotes a *change*, including releases. Only buttons
    // tells us which switches are still held after a chord transition.
    const buttons = point.buttons | (down ? (buttonMask[point.button] ?? 0) : 0)
    const sides = buttons & (forward | backward)
    const previous = contact?.navigation
    if (previous === undefined) {
      if (!sides || hasEraser(point)) return false
      // A barrel-only report during a stroke is not a new position or a lift.
      if (contact?.drawing) return !(buttons & (tip | eraser))
      if (!contact) {
        contact = { id: point.pointerId, type: point.pointerType, drawing: false, erasing: false }
        capture(point)
      }
    }
    if (!contact) return false
    contact.navigation = sides
    const pressed = sides & ~(previous ?? 0)
    if (pressed) {
      const x = point.clientX - bounds.left
      const y = point.clientY - bounds.top
      if (pressed & forward) navigate(1, ctrl, x, y)
      if (pressed & backward) navigate(-1, ctrl, x, y)
    }
    if (!buttons) release()
    return true
  }

  function down(event: PointerEvent) {
    if (!accepts(event)) return
    event.preventDefault()
    const bounds = element.getBoundingClientRect()
    if (contact?.secondaryDrag || startSecondary(event, bounds, !!event.ctrlKey)) return
    if (navigation(event, bounds, true, !!event.ctrlKey) || contact) return
    const erasing = hasEraser(event)
    const drawing = erasing || event.button === 0 || (event.buttons & tip) !== 0
    contact = { id: event.pointerId, type: event.pointerType, drawing, erasing }
    capture(event)
    emit(drawing ? 'start' : 'hover', [sample(event, bounds, erasing)])
  }

  function move(event: PointerEvent) {
    if (!accepts(event)) return
    const bounds = element.getBoundingClientRect()
    const coalesced = event.getCoalescedEvents?.()
    // A parent summarizes its coalesced events. Appending it would duplicate a point.
    const events = coalesced?.length ? coalesced : [event]
    let batch: Sample[] = []
    for (const point of events) {
      const ctrl = !!(point.ctrlKey || event.ctrlKey)
      if (contact?.secondaryDrag) {
        if (point.buttons & secondary) {
          if (contact.drawing) batch.push(sample(point, bounds, false))
        } else {
          if (batch.length) emit('move', batch)
          batch = []
          finishSecondary(point, bounds)
        }
        continue
      }
      if (startSecondary(point, bounds, ctrl, batch)) {
        batch = []
        continue
      }
      if (navigation(point, bounds, false, ctrl)) continue
      // A barrel button can stay held across tip contacts. Chord changes arrive
      // through movement events without additional pointerdown/pointerup pairs.
      const drawing =
        (point.buttons & tip) !== 0 ||
        (point.pointerType === 'pen' && (point.buttons & eraser) !== 0)
      if (contact && drawing !== contact.drawing) {
        if (batch.length) emit(contact.drawing ? 'move' : 'hover', batch)
        batch = []
        contact.drawing = drawing
        if (drawing) contact.erasing = hasEraser(point)
        // A move with no buttons after a missed pointerup is already hover.
        // It may be arbitrarily far from the last ink sample.
        if (!drawing && point.buttons === 0) emit('end', [])
        else emit(drawing ? 'start' : 'end', [sample(point, bounds, contact.erasing)])
      } else {
        batch.push(sample(point, bounds, contact?.drawing ? contact.erasing : hasEraser(point)))
      }
    }
    if (batch.length) emit(contact?.drawing ? 'move' : 'hover', batch)
    // A zero-button update can be the first event after a missed release.
    if (contact && !contact.drawing && contact.navigation === undefined && event.buttons === 0)
      release()
  }

  function up(event: PointerEvent) {
    if (event.pointerId !== contact?.id) return
    if (contact.secondaryDrag) return finishSecondary(event, element.getBoundingClientRect())
    const { drawing, erasing, navigation } = contact
    if (navigate && event.buttons & (tip | eraser)) return
    release()
    if (navigation !== undefined) return
    if (navigate && drawing && event.button >= 1 && event.button <= 4) {
      emit('end', [])
      return
    }
    emit(drawing ? 'end' : 'hover', [sample(event, element.getBoundingClientRect(), erasing)])
  }

  function interrupted(event: PointerEvent) {
    if (event.pointerId === nearbyPen) nearbyPen = undefined
    if (event.pointerId === contact?.id) cancel()
  }

  element.addEventListener('pointerenter', approach, options)
  element.addEventListener('pointerdown', down, options)
  element.addEventListener(mode, move as EventListener, options)
  element.addEventListener('pointerup', up, options)
  element.addEventListener('pointercancel', interrupted, options)
  element.addEventListener(
    'lostpointercapture',
    (event) => {
      if (event.pointerId === contact?.id) interrupted(event)
    },
    options,
  )
  element.addEventListener(
    'pointerleave',
    (event) => {
      if (!element.hasPointerCapture(event.pointerId)) interrupted(event)
    },
    options,
  )
  element.addEventListener('contextmenu', (event) => event.preventDefault(), options)
  if (navigate || claimSecondary)
    element.addEventListener('auxclick', (event) => event.preventDefault(), options)
  view?.addEventListener('blur', reset, options)
  view?.addEventListener('pagehide', reset, options)
  doc.addEventListener(
    'visibilitychange',
    () => {
      if (doc.hidden) reset()
    },
    options,
  )

  return {
    mode,
    dispose() {
      controller.abort()
      reset()
    },
  }
}
