import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createInputSource, packSamples, type Phase, type Sample } from '../../src/engine/input'

type Fields = Partial<PointerEvent>

function pointer(name: string, fields: Fields = {}): PointerEvent {
  const event = new Event(name, { cancelable: true })
  const properties = {
    pointerId: 7,
    pointerType: 'pen',
    clientX: 30.25,
    clientY: 60,
    timeStamp: 100.125,
    pressure: 0.625,
    buttons: 1,
    button: name === 'pointerdown' ? 0 : -1,
    ...fields,
  }
  for (const [key, value] of Object.entries(properties)) {
    Object.defineProperty(event, key, { value })
  }
  return event as PointerEvent
}

function fixture(raw = false, captureAvailable = true) {
  const view = new EventTarget()
  const doc = Object.assign(new EventTarget(), { defaultView: view, hidden: false })
  const captures = new Set<number>()
  const surface = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 20, top: 40.5 }),
    setPointerCapture(id: number) {
      if (!captureAvailable) throw new DOMException('Unavailable ID', 'NotFoundError')
      captures.add(id)
    },
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: (id: number) => captures.delete(id),
  })
  if (raw) Object.assign(view, { onpointerrawupdate: null })
  const batches: { phase: Phase; samples: Sample[] }[] = []
  const input = createInputSource(surface as unknown as HTMLElement, (phase, samples) => {
    batches.push({ phase, samples })
  })
  const fire = (name: string, fields?: Fields) => surface.dispatchEvent(pointer(name, fields))
  const phases = () => batches.map((batch) => batch.phase)
  return { view, doc, captures, input, batches, fire, phases }
}

describe('Pointer Events', () => {
  it.each([true, false])('uses one movement source and only coalesced children (raw=%s)', (raw) => {
    const { input, fire, batches, phases } = fixture(raw)
    expect(input.mode).toBe(raw ? 'pointerrawupdate' : 'pointermove')
    fire('pointerdown')
    const getCoalescedEvents = () => [
      pointer(input.mode, { clientX: 15, timeStamp: 110, pressure: 0.1 }),
      pointer(input.mode, { clientX: 50, timeStamp: 111, pressure: 1 }),
    ]
    fire('pointermove', { getCoalescedEvents })
    fire('pointerrawupdate', { getCoalescedEvents })
    fire(input.mode, { getCoalescedEvents: () => [] })
    fire('pointerup', { buttons: 0, pressure: 0 })
    expect(phases()).toEqual(['start', 'move', 'move', 'end'])
    expect(batches[1]?.samples.map(({ x, time, pressure }) => [x, time, pressure])).toEqual([
      [-5, 110, 0.1],
      [30, 111, 1],
    ])
    expect(batches[2]?.samples).toHaveLength(1)
    expect(batches[3]?.samples[0]?.pressure).toBe(0)
  })

  it('keeps fractional coordinates, tilt, twist and timestamp until worker transfer', () => {
    const { fire, batches } = fixture()
    fire('pointerdown', { tiltX: -37, tiltY: 22, twist: 359, button: 5, buttons: 32 })
    fire('pointermove', { timeStamp: 101.25, buttons: 32 })
    fire('pointerup', { button: 5, buttons: 0, pressure: 0, timeStamp: 102 })
    const samples = batches.flatMap((batch) => batch.samples)
    expect(samples.every((point) => point.eraser)).toBe(true)
    const buffer = packSamples(samples)
    const received = structuredClone(buffer, { transfer: [buffer] })
    expect(buffer.byteLength).toBe(0)
    expect([...new Float64Array(received)]).toEqual([
      10.25, 19.5, 0.625, -37, 22, 359, 100.125, 1, 10.25, 19.5, 0.625, 0, 0, 0, 101.25, 1, 10.25,
      19.5, 0, 0, 0, 0, 102, 1,
    ])
    expect(packSamples([]).byteLength).toBe(0)
  })

  it('reports hover and secondary clicks, forcing mouse pressure to one', () => {
    const { fire, batches, phases } = fixture()
    const fields = { pointerType: 'mouse', pressure: 0, buttons: 0 }
    fire('pointermove', fields)
    fire('pointerdown', { ...fields, buttons: 2, button: 2 })
    fire('pointerup', fields)
    fire('pointerdown', { ...fields, pressure: 0.5, buttons: 1 })
    expect(phases()).toEqual(['hover', 'hover', 'hover', 'start'])
    expect(batches.every(({ samples }) => samples[0]?.pressure === 1)).toBe(true)
    expect(batches[1]?.samples[0]?.buttons).toBe(2)
    expect(fire('contextmenu')).toBe(false)
  })

  it('observes tip transitions even when the barrel stays pressed', () => {
    const { fire, phases, batches } = fixture()
    fire('pointerdown', { button: 2, buttons: 2 })
    fire('pointermove', {
      getCoalescedEvents: () => [
        pointer('pointermove', { button: 0, buttons: 3 }),
        pointer('pointermove', { buttons: 3 }),
        pointer('pointermove', { button: 0, buttons: 2, pressure: 0 }),
      ],
    })
    fire('pointerup', { button: 2, buttons: 0 })
    expect(phases()).toEqual(['hover', 'start', 'move', 'end', 'hover'])
    expect(batches.map(({ samples }) => samples[0]?.buttons)).toEqual([2, 3, 3, 2, 0])
  })

  it('recovers from a missed release without drawing from hover', () => {
    const { fire, phases, captures, batches } = fixture()
    fire('pointerdown')
    fire('pointermove', { buttons: 0, pressure: 0, clientX: 1105, clientY: 0 })
    expect(batches.at(-1)).toEqual({ phase: 'end', samples: [] })
    expect(captures.size).toBe(0)
    fire('pointermove', { buttons: 0, pressure: 0 })
    fire('pointerdown')
    expect(phases()).toEqual(['start', 'end', 'hover', 'start'])
  })

  it('prioritizes the pen over touch and ignores events from unrelated pointers', () => {
    const { fire, phases, captures } = fixture()
    const touch = { pointerType: 'touch', pointerId: 91 }
    fire('pointerdown', touch)
    fire('pointerenter')
    fire('pointerdown', touch)
    fire('pointerdown')
    fire('pointercancel', touch)
    fire('pointerup', touch)
    fire('pointermove', { pointerType: 'mouse', pointerId: 9 })
    fire('pointerdown', touch)
    expect([...captures]).toEqual([7])
    fire('pointerup', { buttons: 0 })
    fire('pointerdown', touch)
    fire('pointerleave')
    fire('pointerdown', touch)
    expect(phases()).toEqual(['start', 'cancel', 'start', 'end', 'start'])
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur', 'pagehide', 'hidden'])(
    'cancels once on %s, releases the pointer and accepts another stroke',
    (cause) => {
      const { fire, phases, captures, view, doc, batches } = fixture()
      fire('pointerdown')
      fire('pointerleave')
      expect(phases()).toEqual(['start'])
      if (cause === 'hidden') {
        doc.hidden = true
        doc.dispatchEvent(new Event('visibilitychange'))
      } else if (cause === 'blur' || cause === 'pagehide') {
        view.dispatchEvent(new Event(cause))
      } else {
        fire(cause)
      }
      fire('lostpointercapture')
      fire('pointerup')
      expect(captures.size).toBe(0)
      expect(batches[1]).toEqual({ phase: 'cancel', samples: [] })
      fire('pointerdown', { pointerId: 90 })
      expect(phases()).toEqual(['start', 'cancel', 'start'])
    },
  )

  it('handles missing capture by cancelling on leave and detaches listeners on dispose', () => {
    const { fire, phases, input } = fixture(true, false)
    fire('pointerdown')
    fire('pointerleave')
    fire('pointerdown')
    input.dispose()
    input.dispose()
    fire('pointerdown')
    fire(input.mode)
    expect(fire('contextmenu')).toBe(true)
    expect(phases()).toEqual(['start', 'cancel', 'start', 'cancel'])
  })

  it('balances every start with exactly one end or cancellation under arbitrary interruptions', () => {
    const actions = fc.array(
      fc.record({
        name: fc.constantFrom(
          'pointerdown',
          'pointermove',
          'pointercancel',
          'pointerup',
          'pointerleave',
          'lostpointercapture',
          'blur',
        ),
        pointerType: fc.constantFrom('pen', 'mouse', 'touch'),
        buttons: fc.constantFrom(0, 1, 2, 3, 32),
      }),
      { maxLength: 80 },
    )
    fc.assert(
      fc.property(actions, (sequence) => {
        const { fire, view, input, phases, captures } = fixture()
        for (const { name, pointerType, buttons } of sequence) {
          if (name === 'blur') view.dispatchEvent(new Event('blur'))
          else
            fire(name, {
              pointerType,
              buttons,
              pointerId: pointerType === 'pen' ? 7 : pointerType === 'mouse' ? 2 : 10,
            })
        }
        input.dispose()
        let active = false
        for (const phase of phases()) {
          if (phase === 'hover') continue
          expect(active).toBe(phase !== 'start')
          active = phase === 'start' || phase === 'move'
        }
        expect(active).toBe(false)
        expect(captures.size).toBe(0)
      }),
      { seed: 17013 },
    )
  })
})
