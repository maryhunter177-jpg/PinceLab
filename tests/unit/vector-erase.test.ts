import { describe, expect, it } from 'vitest'
import type { PathNode, Shape } from '../../src/core/model'
import { eraseVectors } from '../../src/engine/vector/erase'
import { makeShape } from '../../src/engine/vector/geometry'

const style = { stroke: '#234567', fill: null, width: 4 }
const origin = { x: 0, y: 0 }
const center = { x: 50, y: 0 }
const line = makeShape('line', origin, { x: 100, y: 0 }, style)
const box = makeShape('rectangle', origin, { x: 100, y: 100 }, style)

describe('vector eraser', () => {
  it('erases a dab, clears round caps and leaves the rest as editable straight paths', () => {
    const before = structuredClone(line)
    const untouched = makeShape('line', { x: 0, y: 50 }, { x: 100, y: 50 }, style)
    const cut = eraseVectors([line, untouched], center, center, 8)
    expect(cut).toHaveLength(3)
    expect(cut[0]).toMatchObject({ ...style, id: line.id, closed: false })
    expect(cut[1]).toMatchObject({ ...style, closed: false })
    expect(new Set(cut.map((part) => part.id)).size).toBe(3)
    expect(cut[0].nodes).toHaveLength(2)
    expect(cut[1].nodes).toHaveLength(2)
    expect(cut[0].nodes[1].x).toBeCloseTo(40, 5)
    expect(cut[1].nodes[0].x).toBeCloseTo(60, 5)
    expect(cut[1].nodes[0].out).toBeUndefined()
    expect(cut[2]).toBe(untouched)
    expect(line).toEqual(before)
    expect(eraseVectors(cut, center, center, 8)).toBe(cut)
  })

  it('sweeps the whole gap between events and respects the varying width at each cut', () => {
    const path = { ...line, width: 20, nodes: [{ ...origin, pressure: 0 }, line.nodes[1]] }
    const cut = eraseVectors([path], { x: 50, y: -300 }, { x: 50, y: 300 }, 5)
    expect(cut).toHaveLength(2)
    const left = cut[0].nodes[1]
    const right = cut[1].nodes[0]
    expect(left.x).toBeCloseTo(45 / 1.1, 5)
    expect(right.x).toBeCloseTo(55 / 0.9, 5)
    expect(left.pressure).toBeCloseTo(left.x / 100)
    expect(right.pressure).toBeCloseTo(right.x / 100)
  })

  it('handles a parallel sweep with both round ends, a miss and a full deletion', () => {
    const shapes = [line]
    expect(eraseVectors(shapes, { x: 0, y: 9 }, { x: 100, y: 9 }, 6)).toBe(shapes)
    const cut = eraseVectors(shapes, { x: 30, y: 6 }, { x: 70, y: 6 }, 8)
    expect(cut[0].nodes[1].x).toBeCloseTo(22, 5)
    expect(cut[1].nodes[0].x).toBeCloseTo(78, 5)
    expect(eraseVectors(shapes, origin, line.nodes[1], 2)).toEqual([])
    expect(eraseVectors([{ ...line, nodes: [center] }], origin, line.nodes[1], 2)).toEqual([])
  })

  it('joins the uncut parts through the original seam and opens the closing edge', () => {
    const dab = { x: 0, y: 50 }
    const cut = eraseVectors([box], dab, dab, 3)
    expect(cut).toHaveLength(1)
    expect(cut[0].closed).toBe(false)
    expect(cut[0].nodes.slice(1, -1)).toEqual(box.nodes)
    expect(cut[0].nodes[0].y).toBeCloseTo(45, 5)
    expect(cut[0].nodes.at(-1)?.y).toBeCloseTo(55, 5)
    const corner = eraseVectors([box], origin, origin, 3)
    expect(corner).toHaveLength(1)
    expect(corner[0].nodes).toHaveLength(5)
    expect(corner[0].nodes[0].x).toBeCloseTo(5, 5)
    expect(corner[0].nodes.at(-1)?.y).toBeCloseTo(5, 5)
  })

  it('makes separate open paths for multiple crossings and does not delete hollow interiors', () => {
    const shapes = [box]
    const inside = { x: 50, y: 50 }
    expect(eraseVectors(shapes, inside, inside, 10)).toBe(shapes)
    const cut = eraseVectors(shapes, { x: -100, y: 50 }, { x: 200, y: 50 }, 5)
    expect(cut.map((part) => part.nodes.length)).toEqual([4, 4])
    expect(cut.every((part) => !part.closed)).toBe(true)
  })

  it('keeps all handles on untouched ellipse segments and does not reconnect its cut ends', () => {
    const ellipse = makeShape('ellipse', origin, { x: 100, y: 100 }, style)
    const before = structuredClone(ellipse)
    const cut = eraseVectors([ellipse], center, center, 8)
    expect(cut).toHaveLength(1)
    expect(cut[0].nodes).toHaveLength(5)
    expect(cut[0].nodes[1].out).toEqual(ellipse.nodes[1].out)
    expect(cut[0].nodes[2]).toEqual(ellipse.nodes[2])
    expect(cut[0].nodes[3].in).toEqual(ellipse.nodes[3].in)
    expect(cut[0].nodes[0].in).toBeUndefined()
    expect(cut[0].nodes.at(-1)?.out).toBeUndefined()
    expect(ellipse).toEqual(before)
  })

  it('removes filled shapes on an interior dab or a crossing between outside samples', () => {
    const filled = { ...box, stroke: null, fill: '#336699' }
    const inside = { x: 50, y: 50 }
    expect(eraseVectors([filled], inside, inside, 2)).toEqual([])
    expect(eraseVectors([filled], { x: -10, y: 50 }, { x: 110, y: 50 }, 2)).toEqual([])
    expect(eraseVectors([{ ...filled, closed: false }], { x: -10, y: 50 }, inside, 2)).toEqual([])
  })

  it('preserves Bézier geometry at the original pressure parameters across multiple cuts', () => {
    const nodes: PathNode[] = [
      { x: 0, y: 0, pressure: 0, out: { x: 0, y: 100 } },
      { x: 100, y: 0, pressure: 1, in: { x: 100, y: 100 } },
    ]
    const path: Shape = { ...line, nodes }
    const parts = eraseVectors([path], { x: -10, y: 50 }, { x: 110, y: 50 }, 3)
    expect(parts).toHaveLength(3)
    for (const part of parts) {
      const [a, d] = part.nodes
      expect(part.nodes).toHaveLength(2)
      expect(a.in).toBeUndefined()
      expect(d.out).toBeUndefined()
      for (const key of ['x', 'y'] as const) {
        const mid = (a[key] + 3 * a.out![key] + 3 * d.in![key] + d[key]) / 8
        const t = (a.pressure! + d.pressure!) / 2
        const expected = key === 'x' ? 100 * t * t * (3 - 2 * t) : 300 * t * (1 - t)
        expect(mid).toBeCloseTo(expected, 6)
      }
    }
  })
})
