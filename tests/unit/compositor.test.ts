import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import type { Blend, Layer, Project } from '../../src/core/model'
import { compose } from '../../src/engine/compositor'
import { makeShape } from '../../src/engine/vector'

function layer(rgba: number[], options: Partial<Layer> = {}): Layer {
  return {
    id: crypto.randomUUID(),
    name: 'L',
    type: 'raster',
    visible: true,
    locked: false,
    alphaLock: false,
    clip: false,
    opacity: 1,
    blend: 'normal',
    pixels: rgba.length ? new Uint8ClampedArray(rgba) : undefined,
    ...options,
  }
}
const project = (...layers: Layer[]): Project => ({ width: 1, height: 1, white: false, layers })
const red = [255, 0, 0, 255]
const blue = [0, 0, 255, 255]
const clear = [0, 0, 0, 0]

describe('straight RGBA compositing', () => {
  const golden: Record<Blend, number[]> = {
    normal: [192, 128, 64, 255],
    multiply: [48, 64, 48, 255],
    screen: [208, 192, 208, 255],
    overlay: [96, 128, 161, 255],
    lighten: [192, 128, 192, 255],
    darken: [64, 128, 64, 255],
  }
  for (const mode of Object.keys(golden) as Blend[]) {
    it('matches the byte golden for ' + mode, () => {
      const art = project(layer([64, 128, 192, 255]), layer([192, 128, 64, 255], { blend: mode }))
      expect([...compose(art)]).toEqual(golden[mode])
    })
  }

  it('limits blending to the intersection of two semitransparent layers', () => {
    const art = project(
      layer(red, { opacity: 0.5 }),
      layer(blue, { opacity: 0.5, blend: 'multiply' }),
    )
    // 128/255 from the quantized backdrop, then 50% blue over it.
    expect([...compose(art)]).toEqual([85, 0, 85, 192])
  })

  it('keeps original pixels available after transferring a composed frame', () => {
    const art = project(layer(red, { locked: true, alphaLock: true }))
    const copy = compose(art)
    structuredClone(copy.buffer, { transfer: [copy.buffer] })
    expect([...compose(art)]).toEqual(red)
    expect(art.layers[0].pixels?.byteLength).toBe(4)
  })

  it('applies paper after compositing and honors the override', () => {
    const art = { ...project(layer(blue, { opacity: 0.5, blend: 'screen' })), white: true }
    expect([...compose(art)]).toEqual([127, 127, 255, 255])
    expect([...compose(art, false)]).toEqual([0, 0, 255, 128])
    expect([...compose(project())]).toEqual(clear)
    expect([...compose(project(), true)]).toEqual([255, 255, 255, 255])
  })

  it('uses the first unclipped base for all siblings and respects hidden bases', () => {
    const base = layer([...red, ...clear])
    const first = layer([...clear, ...red], { clip: true })
    const second = layer([...blue, ...blue], { clip: true })
    const art = { ...project(base, first, second), width: 2 }
    expect([...compose(art)]).toEqual([...blue, ...clear])
    base.visible = false
    expect([...compose(art)]).toEqual([...clear, ...clear])
    expect([...compose(project(layer(red, { clip: true })))]).toEqual(clear)
  })

  it('includes mask opacity and prevents inactive bases from falling through', () => {
    const art = project(layer(red), layer(blue, { opacity: 0.5 }), layer(red, { clip: true }))
    expect([...compose(art)]).toEqual([192, 0, 64, 255])
    art.layers[1].visible = false
    art.layers[2].pixels = new Uint8ClampedArray(blue)
    expect([...compose(art)]).toEqual(red)
  })

  it('isolates nested group opacity, blend and clip state', () => {
    const child = layer([], { type: 'group', children: [layer(red), layer(blue)] })
    const parent = layer([], { type: 'group', children: [child], opacity: 0.5 })
    const art = project(layer(red), parent)
    expect([...compose(art)]).toEqual([128, 0, 128, 255])
    parent.blend = 'multiply'
    expect([...compose(art)]).toEqual([128, 0, 0, 255])
    child.clip = true
    expect([...compose(art)]).toEqual(red)
  })

  it('composes editable vectors over pixels before applying the shared opacity', () => {
    const shape = makeShape(
      'rectangle',
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { stroke: null, fill: '#ff0000', width: 1 },
    )
    for (const type of ['raster', 'vector'] as const) {
      const mixed = layer([...blue, ...blue], { type, shapes: [shape], opacity: 0.5 })
      expect([...compose({ ...project(mixed), width: 2 })]).toEqual([
        255, 0, 0, 128, 0, 0, 255, 128,
      ])
      expect([...mixed.pixels!]).toEqual([...blue, ...blue])
    }
  })

  it('invalidates vector snapshots after size or immutable content changes', () => {
    const shape = makeShape(
      'rectangle',
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { stroke: null, fill: '#ff0000', width: 1 },
    )
    const vector = layer([], { type: 'vector', shapes: [shape] })
    const art = project(vector)
    compose(art).fill(0)
    expect([...compose(art)]).toEqual(red)
    expect([...compose({ ...art, width: 2 })]).toEqual([...red, ...red])
    vector.shapes = [{ ...shape, fill: '#0000ff' }]
    expect([...compose(art)]).toEqual(blue)
  })

  it('matches a normalized source-over reference for arbitrary colors and alpha', () => {
    const byte = fc.integer({ min: 0, max: 255 })
    const rgba = fc.tuple(byte, byte, byte, byte)
    fc.assert(
      fc.property(rgba, rgba, (bg, fg) => {
        const result = compose(project(layer(bg), layer(fg)))
        const a = fg[3] / 255
        const b = bg[3] / 255
        const out = 1 - (1 - a) * (1 - b)
        expect(Math.abs(out * 255 - result[3])).toBeLessThanOrEqual(0.500001)
        if (!out) return
        for (let c = 0; c < 3; c++) {
          const color = (fg[c] * a + bg[c] * b * (1 - a)) / out
          expect(Math.abs(color - result[c])).toBeLessThanOrEqual(0.500001)
        }
      }),
      { seed: 9123, numRuns: 250 },
    )
  })
})
