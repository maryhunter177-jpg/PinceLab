import { describe, expect, it } from 'vitest'
import type { Layer, Project, Shape } from '../../src/core/model'
import { hitShape, makeShape, renderVectors, shapePath, svg } from '../../src/engine/vector'

const paint = { stroke: null, fill: '#2878c8', width: 2 }
const outline = { stroke: '#ff0000', fill: null, width: 2 }
const rgba = [40, 120, 200, 255]
const start = { x: 2, y: 2 }
const end = { x: 14, y: 14 }
const rect = makeShape('rectangle', start, end, paint)
const circle = makeShape('ellipse', end, start, paint)
const pixel = (pixels: Uint8ClampedArray, x: number, y: number) => [
  ...pixels.slice((y * 16 + x) * 4, (y * 16 + x + 1) * 4),
]
const layer = (shapes: Shape[], args: Partial<Layer> = {}): Layer => ({
  id: 'layer',
  name: 'Ink <a> & b',
  type: 'vector',
  shapes,
  visible: true,
  locked: false,
  clip: false,
  alphaLock: false,
  opacity: 1,
  blend: 'normal',
  ...args,
})
const art = (...layers: Layer[]): Project => ({ width: 16, height: 16, layers, white: false })

describe('Bézier geometry and coverage', () => {
  it('builds independent shapes and ignores raw pointer pressure on geometric tools', () => {
    const point = { x: 2, y: 2, pressure: 0.25 }
    const line = makeShape('line', point, end, { ...paint, stroke: '#000000' })
    point.x = 100
    expect(line.nodes).toEqual([start, end])
    expect(line.fill).toBeNull()
    expect(line.id).not.toBe(rect.id)
    expect(shapePath(line)).toBe('M2 2 L14 14')
    expect(shapePath(rect)).toBe('M2 2 L14 2 L14 14 L2 14 Z')
  })

  it('uses exactly four cubics including the closing segment of an inverted ellipse', () => {
    expect(shapePath(circle).match(/C/g)).toHaveLength(4)
    const pixels = renderVectors([circle], 16, 16)
    expect(pixel(pixels, 8, 8)).toEqual(rgba)
    expect(pixel(pixels, 2, 2)[3]).toBe(0)
    expect(pixel(pixels, 3, 3)[3]).toBeGreaterThan(0)
    expect(pixel(pixels, 3, 3)[3]).toBeLessThan(255)
    const alpha = pixels.reduce((sum, v, i) => sum + (i % 4 === 3 ? v / 255 : 0), 0)
    expect(Math.abs(alpha - Math.PI * 36)).toBeLessThan(3)
  })

  it('clips paths to the document, preserving straight color at antialiased edges', () => {
    const box = makeShape('rectangle', { x: -30, y: -10 }, { x: 5.25, y: 2.5 }, paint)
    const pixels = renderVectors([box], 16, 16)
    expect(pixel(pixels, 0, 0)).toEqual(rgba)
    expect(pixel(pixels, 5, 0)).toEqual([40, 120, 200, 64])
    expect(pixel(pixels, 5, 2)).toEqual([40, 120, 200, 32])
    expect(pixel(pixels, 6, 0)[3]).toBe(0)
    expect(pixel(pixels, 0, 3)[3]).toBe(0)
  })

  it('uses the real cubic for picking and painting instead of the chord', () => {
    const curve: Shape = {
      ...rect,
      ...outline,
      closed: false,
      nodes: [
        { x: 2, y: 12, out: { x: 2, y: 0 } },
        { x: 14, y: 12, in: { x: 14, y: 0 } },
      ],
    }
    expect(shapePath(curve)).toBe('M2 12 C2 0 14 0 14 12')
    expect(hitShape([curve], { x: 8, y: 3 }, 0)).toBe(curve)
    expect(hitShape([curve], { x: 8, y: 12 }, 0)).toBeUndefined()
    const pixels = renderVectors([curve], 16, 16)
    expect(pixel(pixels, 8, 3)[3]).toBeGreaterThan(200)
    expect(pixel(pixels, 8, 12)[3]).toBe(0)
  })

  it('picks the top painted object and honors stroke tolerance, fill holes and zero-length caps', () => {
    const hollow = { ...rect, ...outline }
    expect(hitShape([rect, circle], { x: 8, y: 8 }, 0)).toBe(circle)
    expect(hitShape([rect, hollow], { x: 8, y: 8 }, 0)).toBe(rect)
    expect(hitShape([hollow], { x: 0, y: 8 }, 1.5)).toBe(hollow)
    expect(hitShape([hollow], { x: 0, y: 8 }, 0)).toBeUndefined()
    const dot = makeShape('line', { x: 8, y: 8 }, { x: 8, y: 8 }, outline)
    expect(pixel(renderVectors([dot], 16, 16), 8, 8)[3]).toBeGreaterThan(150)
    expect(hitShape([dot], { x: 8, y: 8 }, 0)).toBe(dot)
  })

  it('renders line width from pressure and exports the expanded outline', () => {
    const line: Shape = {
      ...rect,
      ...outline,
      width: 8,
      closed: false,
      nodes: [
        { x: 2, y: 8, pressure: 0.1 },
        { x: 14, y: 8, pressure: 1 },
      ],
    }
    const pixels = renderVectors([line], 16, 16)
    expect(pixel(pixels, 2, 10)[3]).toBe(0)
    expect(hitShape([line], { x: 2, y: 10 }, 2)).toBe(line)
    expect(hitShape([line], { x: 2, y: 10 }, 0)).toBeUndefined()
    expect(pixel(pixels, 13, 10)).toEqual([255, 0, 0, 255])
    const doc = svg(art(layer([line])))
    expect(doc).toContain('fill="#ff0000"')
    expect(doc).not.toContain('stroke-width=')
  })

  it('leaves an empty path transparent and paints the stroke over its own fill', () => {
    const empty = { ...rect, nodes: [] }
    expect(renderVectors([empty], 16, 16).every((v) => v === 0)).toBe(true)
    expect(hitShape([empty], start, 1)).toBeUndefined()
    const pixels = renderVectors([{ ...rect, stroke: '#ff0000' }], 16, 16)
    expect(pixel(pixels, 2, 8)).toEqual([255, 0, 0, 255])
    expect(pixel(pixels, 8, 8)).toEqual(rgba)
  })
})

describe('standalone vector SVG', () => {
  it('escapes layer names, keeps groups and shares one alpha mask for a clip chain', () => {
    const base = layer([circle], { opacity: 0.75 })
    const clipped = layer([rect], { clip: true, blend: 'multiply' })
    const group = layer([], { type: 'group', children: [base, clipped, clipped] })
    const text = svg({ ...art(group), white: true })
    expect(text).toContain('viewBox="0 0 16 16"')
    expect(text).toContain('Ink &lt;a&gt; &amp; b')
    expect(text).toContain('opacity="0.75"')
    expect(text).toContain('mix-blend-mode:multiply')
    expect(text.match(/<mask /g)).toHaveLength(1)
    expect(text.match(/mask="url\(#mask-layer0\)"/g)).toHaveLength(2)
    expect(text).toContain('<rect width="100%" height="100%" fill="#ffffff"/>')
  })

  it('does not leak clipped vectors if their base is invisible, raster or absent', () => {
    const clipped = layer([circle], { clip: true })
    const doc = svg(
      art(
        clipped,
        layer([rect], { visible: false }),
        clipped,
        layer([], { type: 'raster' }),
        clipped,
      ),
    )
    expect(doc).not.toContain('<path')
    expect(doc).not.toContain('<mask')
  })
})
